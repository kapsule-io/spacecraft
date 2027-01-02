# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import json
from datetime import datetime
from django.core.serializers.json import DjangoJSONEncoder

# Django imports
from django.db.models import (
    Exists,
    OuterRef,
    Q,
    Value,
    UUIDField,
    Count,
    Case,
    When,
    IntegerField,
)
from django.http import StreamingHttpResponse
from django.contrib.postgres.aggregates import ArrayAgg
from django.contrib.postgres.fields import ArrayField
from django.db.models.functions import Coalesce

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import allow_permission, ROLE
from plane.app.serializers import PageBinaryUpdateSerializer
from plane.app.serializers.favorite import get_favorite_entities
from plane.db.models import (
    Page,
    PageLog,
    UserFavorite,
    UserRecentVisit,
)
from plane.utils.error_codes import ERROR_CODES
from plane.utils.live_access import refresh_live_page_access
from plane.utils.order_queryset import PAGE_ORDER_BY_ALLOWLIST, sanitize_order_by

# Local imports
from ..base import BaseAPIView, BaseViewSet
from plane.bgtasks.page_transaction_task import page_transaction
from plane.bgtasks.page_version_task import track_page_version
from plane.bgtasks.recent_visited_task import recent_visited_task
from plane.bgtasks.copy_s3_object import copy_s3_objects_of_description_and_assets
from .scope import ProjectPageScopeMixin, WorkspacePageScopeMixin


class PageViewSet(ProjectPageScopeMixin, BaseViewSet):
    model = Page
    search_fields = ["name"]

    def get_queryset(self):
        subquery = UserFavorite.objects.filter(
            user=self.request.user,
            entity_type="page",
            entity_identifier=OuterRef("pk"),
            workspace__slug=self.kwargs.get("slug"),
        )
        return self.filter_queryset(
            self.scope.visible_pages()
            .prefetch_related("projects")
            .select_related("workspace")
            .select_related("owned_by")
            .annotate(is_favorite=Exists(subquery))
            .prefetch_related("labels")
            # Sanitize the user-supplied order_by against an allowlist: Django
            # resolves the field at call time, so an unknown field raises
            # FieldError (500 DoS) and a relation path (e.g. owned_by__password)
            # enables ORM relational traversal. Favourites stay
            # pinned first; the sanitized user ordering is the secondary sort
            # (a single .order_by() so it is not overridden), with id as a
            # stable tiebreak for pagination.
            .order_by(
                "-is_favorite",
                sanitize_order_by(
                    self.request.GET.get("order_by", "-created_at"),
                    PAGE_ORDER_BY_ALLOWLIST,
                    default="-created_at",
                ),
                "id",
            )
            .annotate(
                label_ids=Coalesce(
                    ArrayAgg(
                        "page_labels__label_id",
                        distinct=True,
                        filter=~Q(page_labels__label_id__isnull=True),
                    ),
                    Value([], output_field=ArrayField(UUIDField())),
                ),
                project_ids=Coalesce(
                    ArrayAgg("projects__id", distinct=True, filter=Q(projects__id__isnull=False)),
                    Value([], output_field=ArrayField(UUIDField())),
                ),
            )
            .distinct()
        )

    def create(self, request, slug, project_id=None):
        serializer = self.serializer_class(
            data=request.data,
            context={
                **self.scope.serializer_context,
                "owned_by_id": request.user.id,
                "description_json": request.data.get("description_json", {}),
                "description_binary": request.data.get("description_binary", None),
                "description_html": request.data.get("description_html", "<p></p>"),
            },
        )

        if serializer.is_valid():
            serializer.save()
            # capture the page transaction
            page_transaction.delay(
                new_description_html=request.data.get("description_html", "<p></p>"),
                old_description_html=None,
                page_id=serializer.data["id"],
            )
            page = self.get_queryset().get(pk=serializer.data["id"])
            serializer = self.detail_serializer_class(page)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def partial_update(self, request, slug, page_id, project_id=None):
        try:
            page = self.get_page(page_id)

            if page.is_locked:
                return Response({"error": "Page is locked"}, status=status.HTTP_400_BAD_REQUEST)

            if page.archived_at:
                return Response(
                    {
                        "error_code": ERROR_CODES["PAGE_ARCHIVED"],
                        "error_message": "PAGE_ARCHIVED",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Only update access if the page owner is the requesting  user
            if page.access != request.data.get("access", page.access) and page.owned_by_id != request.user.id:
                return Response(
                    {"error": "Access cannot be updated since this page is owned by someone else"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            serializer = self.detail_serializer_class(page, data=request.data, partial=True)
            page_description = page.description_html
            page_access = page.access
            if serializer.is_valid():
                serializer.save()
                if page.access != page_access:
                    refresh_live_page_access(page_id)
                # capture the page transaction
                if request.data.get("description_html"):
                    page_transaction.delay(
                        new_description_html=request.data.get("description_html", "<p></p>"),
                        old_description_html=page_description,
                        page_id=page_id,
                    )

                return Response(serializer.data, status=status.HTTP_200_OK)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except Page.DoesNotExist:
            return Response(
                {"error": "Access cannot be updated since this page is owned by someone else"},
                status=status.HTTP_400_BAD_REQUEST,
            )

    def retrieve(self, request, slug, page_id=None, project_id=None):
        page = self.get_queryset().filter(pk=page_id).first()
        track_visit = request.query_params.get("track_visit", "true").lower() == "true"

        # Guest access is enforced by the permission class.
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        else:
            issue_ids = PageLog.objects.filter(page_id=page_id, entity_name="issue").values_list(
                "entity_identifier", flat=True
            )
            data = self.detail_serializer_class(page).data
            data["issue_ids"] = issue_ids
            if track_visit:
                recent_visited_task.delay(
                    slug=slug,
                    entity_name=self.scope.recent_visit_entity,
                    entity_identifier=page_id,
                    user_id=request.user.id,
                    project_id=project_id,
                )
            return Response(data, status=status.HTTP_200_OK)

    def lock(self, request, slug, page_id, project_id=None):
        page = self.get_page(page_id)

        # only the owner or an admin can lock the page, as for archive
        if not self.scope.can_manage(page):
            return Response(
                {"error": "Only the owner or admin can lock the page"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        page.is_locked = True
        page.save()
        refresh_live_page_access(page_id)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def unlock(self, request, slug, page_id, project_id=None):
        page = self.get_page(page_id)

        page.is_locked = False
        page.save()
        refresh_live_page_access(page_id)

        return Response(status=status.HTTP_204_NO_CONTENT)

    def access(self, request, slug, page_id, project_id=None):
        access = request.data.get("access", 0)
        page = self.get_page(page_id)

        # Only update access if the page owner is the requesting user
        if page.access != request.data.get("access", page.access) and page.owned_by_id != request.user.id:
            return Response(
                {"error": "Access cannot be updated since this page is owned by someone else"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        page.access = access
        page.save()
        refresh_live_page_access(page_id)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def list(self, request, slug, project_id=None):
        pages = self.serializer_class(self.get_queryset(), many=True).data
        return Response(pages, status=status.HTTP_200_OK)

    def archive(self, request, slug, page_id, project_id=None):
        page = self.get_page(page_id)

        # only the owner or admin can archive the page
        if not self.scope.can_manage(page):
            return Response(
                {"error": "Only the owner or admin can archive the page"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        UserFavorite.objects.filter(
            entity_type="page",
            entity_identifier=page_id,
            project_id=project_id,
            workspace__slug=slug,
        ).delete()

        Page.objects.filter(pk=page_id).update(archived_at=datetime.now())
        refresh_live_page_access(page_id)

        return Response({"archived_at": str(datetime.now())}, status=status.HTTP_200_OK)

    def unarchive(self, request, slug, page_id, project_id=None):
        page = self.get_page(page_id)

        # only the owner or admin can un archive the page
        if not self.scope.can_manage(page):
            return Response(
                {"error": "Only the owner or admin can un archive the page"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        Page.objects.filter(pk=page_id).update(archived_at=None)
        refresh_live_page_access(page_id)

        return Response(status=status.HTTP_204_NO_CONTENT)

    def destroy(self, request, slug, page_id, project_id=None):
        page = self.get_page(page_id)

        if page.archived_at is None:
            return Response(
                {"error": "The page should be archived before deleting"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not self.scope.can_manage(page):
            return Response(
                {"error": "Only admin or owner can delete the page"},
                status=status.HTTP_403_FORBIDDEN,
            )

        page.delete()
        refresh_live_page_access(page_id)
        # Delete the user favorite page
        UserFavorite.objects.filter(
            project=project_id,
            workspace__slug=slug,
            entity_identifier=page_id,
            entity_type="page",
        ).delete()
        # Delete the page from recent visit
        UserRecentVisit.objects.filter(
            project_id=project_id,
            workspace__slug=slug,
            entity_identifier=page_id,
            entity_name=self.scope.recent_visit_entity,
        ).delete(soft=False)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def summary(self, request, slug, project_id=None):
        stats = (
            self.scope.visible_pages()
            .distinct()
            .aggregate(
                public_pages=Count(
                    Case(
                        When(access=Page.PUBLIC_ACCESS, archived_at__isnull=True, then=1),
                        output_field=IntegerField(),
                    )
                ),
                private_pages=Count(
                    Case(
                        When(access=Page.PRIVATE_ACCESS, archived_at__isnull=True, then=1),
                        output_field=IntegerField(),
                    )
                ),
                archived_pages=Count(Case(When(archived_at__isnull=False, then=1), output_field=IntegerField())),
            )
        )

        return Response(stats, status=status.HTTP_200_OK)


class PageFavoriteViewSet(BaseViewSet):
    model = UserFavorite

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def create(self, request, slug, project_id, page_id):
        # 404 unless the page is in this project and visible to the user
        get_favorite_entities("page", request.user.id, project_id).get(pk=page_id, workspace__slug=slug)
        _ = UserFavorite.objects.create(
            project_id=project_id,
            entity_identifier=page_id,
            entity_type="page",
            user=request.user,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def destroy(self, request, slug, project_id, page_id):
        page_favorite = UserFavorite.objects.get(
            project=project_id,
            user=request.user,
            workspace__slug=slug,
            entity_identifier=page_id,
            entity_type="page",
        )
        page_favorite.delete(soft=False)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PagesDescriptionViewSet(ProjectPageScopeMixin, BaseViewSet):
    def retrieve(self, request, slug, page_id, project_id=None):
        page = self.scope.pages().get(Q(owned_by=request.user) | Q(access=Page.PUBLIC_ACCESS), pk=page_id)
        binary_data = page.description_binary

        def stream_data():
            if binary_data:
                yield binary_data
            else:
                yield b""

        response = StreamingHttpResponse(stream_data(), content_type="application/octet-stream")
        response["Content-Disposition"] = 'attachment; filename="page_description.bin"'
        return response

    def partial_update(self, request, slug, page_id, project_id=None):
        page = self.scope.pages().get(Q(owned_by=request.user) | Q(access=Page.PUBLIC_ACCESS), pk=page_id)

        if page.is_locked:
            return Response(
                {
                    "error_code": ERROR_CODES["PAGE_LOCKED"],
                    "error_message": "PAGE_LOCKED",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if page.archived_at:
            return Response(
                {
                    "error_code": ERROR_CODES["PAGE_ARCHIVED"],
                    "error_message": "PAGE_ARCHIVED",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Store the old description_html before saving (needed for both tasks)
        old_description_html = page.description_html

        # Serialize the existing instance
        existing_instance = json.dumps({"description_html": old_description_html}, cls=DjangoJSONEncoder)

        # Use serializer for validation and update
        serializer = PageBinaryUpdateSerializer(page, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()

            # Capture the page transaction
            if request.data.get("description_html"):
                page_transaction.delay(
                    new_description_html=request.data.get("description_html", "<p></p>"),
                    old_description_html=old_description_html,
                    page_id=page_id,
                )

            # Run background tasks
            track_page_version.delay(
                page_id=page_id,
                existing_instance=existing_instance,
                user_id=request.user.id,
            )
            return Response({"message": "Updated successfully"})
        else:
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class PageDuplicateEndpoint(ProjectPageScopeMixin, BaseAPIView):
    def post(self, request, slug, page_id, project_id=None):
        page = self.get_page(page_id)

        # check for permission
        if page.access == Page.PRIVATE_ACCESS and page.owned_by_id != request.user.id:
            return Response({"error": "Permission denied"}, status=status.HTTP_403_FORBIDDEN)

        page.pk = None
        page.name = f"{page.name} (Copy)"
        page.description_binary = None
        page.owned_by = request.user
        page.created_by = request.user
        page.updated_by = request.user
        page.save()

        self.scope.attach_copy(page)

        page_transaction.delay(
            new_description_html=page.description_html,
            old_description_html=None,
            page_id=page.id,
        )

        # Copy the s3 objects uploaded in the page
        copy_s3_objects_of_description_and_assets.delay(
            entity_name="PAGE",
            entity_identifier=page.id,
            project_id=project_id,
            slug=slug,
            user_id=request.user.id,
        )

        page = (
            Page.objects.filter(pk=page.id)
            .annotate(
                project_ids=Coalesce(
                    ArrayAgg("projects__id", distinct=True, filter=Q(projects__id__isnull=False)),
                    Value([], output_field=ArrayField(UUIDField())),
                )
            )
            .first()
        )
        serializer = self.detail_serializer_class(page)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class WorkspacePageViewSet(WorkspacePageScopeMixin, PageViewSet):
    """The pages of the workspace wiki."""


class WorkspacePagesDescriptionViewSet(WorkspacePageScopeMixin, PagesDescriptionViewSet):
    pass


class WorkspacePageDuplicateEndpoint(WorkspacePageScopeMixin, PageDuplicateEndpoint):
    pass
