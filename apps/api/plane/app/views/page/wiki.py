# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""What only the workspace wiki has: collections, and a trash to restore deleted pages from."""

# Django imports
from django.db import transaction
from django.db.models import Q

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import PageCollectionSerializer, WorkspacePageSerializer
from plane.bgtasks.deletion_task import restore_related_objects
from plane.db.models import Page, PageCollection, Workspace

# Local imports
from ..base import BaseViewSet
from .scope import WorkspacePageScope


class PageCollectionViewSet(BaseViewSet):
    """Members see every collection and may add one; its owner or a workspace admin changes it."""

    model = PageCollection
    serializer_class = PageCollectionSerializer

    def get_collection(self, pk):
        return PageCollection.objects.get(pk=pk, workspace__slug=self.kwargs["slug"])

    def can_manage(self, collection):
        return WorkspacePageScope(self.request.user, self.kwargs["slug"]).can_manage(collection)

    def forbidden(self):
        return Response(
            {"error": "Only the owner or admin can change the collection"}, status=status.HTTP_403_FORBIDDEN
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def list(self, request, slug):
        PageCollection.get_default(Workspace.objects.get(slug=slug))
        collections = PageCollection.objects.filter(workspace__slug=slug)
        return Response(PageCollectionSerializer(collections, many=True).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def create(self, request, slug):
        serializer = PageCollectionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save(workspace=Workspace.objects.get(slug=slug), owned_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def partial_update(self, request, slug, pk):
        collection = self.get_collection(pk)
        if not self.can_manage(collection):
            return self.forbidden()
        serializer = PageCollectionSerializer(collection, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def destroy(self, request, slug, pk):
        collection = self.get_collection(pk)
        if not self.can_manage(collection):
            return self.forbidden()
        if collection.is_default:
            return Response({"error": "The default collection cannot be deleted"}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            # Pages are never deleted with their collection, those in the trash included
            Page.all_objects.filter(collection=collection).update(
                collection=PageCollection.get_default(collection.workspace)
            )
            collection.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WorkspacePageTrashViewSet(BaseViewSet):
    """Deleted wiki pages, until the hard_delete task removes them for good."""

    model = Page

    def deleted_pages(self):
        return Page.all_objects.filter(
            Q(owned_by=self.request.user) | Q(access=Page.PUBLIC_ACCESS),
            workspace__slug=self.kwargs["slug"],
            is_global=True,
            deleted_at__isnull=False,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def list(self, request, slug):
        pages = self.deleted_pages().order_by("-deleted_at")
        data = [
            {**page_data, "deleted_at": page.deleted_at}
            for page, page_data in zip(pages, WorkspacePageSerializer(pages, many=True).data)
        ]
        return Response(data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def restore(self, request, slug, page_id):
        page = self.deleted_pages().get(pk=page_id)
        if not WorkspacePageScope(request.user, slug).can_manage(page):
            return Response({"error": "Only the owner or admin can restore the page"}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            restore_related_objects(page, deleted_since=page.deleted_at)
            # A page is archived before it is deleted: bring it back where it was before both
            page.deleted_at = None
            page.archived_at = None
            page.save(update_fields=["deleted_at", "archived_at", "updated_at"])
        return Response(WorkspacePageSerializer(page).data, status=status.HTTP_200_OK)
