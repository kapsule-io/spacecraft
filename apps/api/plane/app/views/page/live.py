# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE
from plane.app.views.base import BaseAPIView
from plane.db.models import Page, ProjectPage, WorkspaceMember


class PageLiveAccessEndpoint(BaseAPIView):
    """Tell the live server whether the session user may open a page's collaboration socket.

    Hocuspocus loads a document once and hands it to every later connection without fetching
    it again, so the live server asks here on every connection with the user's own cookie.
    The rules mirror ProjectPagePermission: an active project member, only the owner for a
    private page, and guests only reach their own pages unless the project enables
    guest_view_all_features. A page of the workspace wiki is in no project: its rules mirror
    WorkspacePagePermission and its project_id is null. A denial is always a 404 so it never
    confirms the page exists.

    `?action=view` answers {project_id, read_only, frozen}; `?action=edit` answers {project_id} only
    for a user whose role may change the page. frozen means the page is locked or archived, so nobody
    may change it for now. It is not part of read_only because it ends: the live server asks again
    when the page is unlocked or restored (refresh_live_page_access) and then lets people edit. It
    reads the primary (BaseAPIView.use_read_replica is False), so a revoked membership is never
    granted from a lagging replica.
    """

    def get(self, request, slug, page_id):
        action = request.query_params.get("action")
        if action not in ("view", "edit"):
            return Response({"error": "action must be view or edit"}, status=status.HTTP_400_BAD_REQUEST)

        read_only_link = None
        frozen = False
        for project_id, role, owner_id, access, is_locked, archived_at, guests_see_all in self._links(
            request.user, slug, page_id
        ):
            frozen = is_locked or archived_at is not None
            is_owner = owner_id == request.user.id
            is_guest = role == ROLE.GUEST.value
            if not is_owner and (access == Page.PRIVATE_ACCESS or (is_guest and not guests_see_all)):
                continue
            project_id = str(project_id) if project_id else None
            # Guests may view pages they do not own but, like PATCH on the page, never edit them.
            read_only = not is_owner and is_guest
            if action == "edit":
                if read_only:
                    continue
                return Response({"project_id": project_id})
            if read_only:
                # a page linked to several projects: keep looking for a link that allows editing
                read_only_link = read_only_link or project_id
                continue
            return Response({"project_id": project_id, "read_only": False, "frozen": frozen})

        if read_only_link:
            return Response({"project_id": read_only_link, "read_only": True, "frozen": frozen})
        return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)

    def _links(self, user, slug, page_id):
        """What ties the user to the page: a project it is linked to, or the workspace for a wiki page.

        Each is (project_id, role, owner_id, access, is_locked, archived_at, guests_see_all).
        """
        project_links = ProjectPage.objects.filter(
            page_id=page_id,
            workspace__slug=slug,
            deleted_at__isnull=True,
            page__deleted_at__isnull=True,
            project__deleted_at__isnull=True,
            project__project_projectmember__member=user,
            project__project_projectmember__is_active=True,
            project__project_projectmember__deleted_at__isnull=True,
        ).values_list(
            "project_id",
            "project__project_projectmember__role",
            "page__owned_by_id",
            "page__access",
            "page__is_locked",
            "page__archived_at",
            "project__guest_view_all_features",
        )
        yield from project_links

        # A guest never sees the wiki pages of others, so a wiki page is never read-only
        wiki_page = Page.objects.filter(pk=page_id, workspace__slug=slug, is_global=True).first()
        role = (
            WorkspaceMember.objects.filter(workspace__slug=slug, member=user, is_active=True)
            .values_list("role", flat=True)
            .first()
        )
        if wiki_page and role:
            yield (
                None,
                role,
                wiki_page.owned_by_id,
                wiki_page.access,
                wiki_page.is_locked,
                wiki_page.archived_at,
                False,
            )
