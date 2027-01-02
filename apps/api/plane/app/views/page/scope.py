# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Where pages live: in a project, or in the workspace wiki.

The page endpoints behave the same in both places. What differs is which pages they reach, which
membership gives the role, and what a new page is attached to. A scope holds those differences, so
that the views hold none of them.
"""

# Python imports
from abc import ABC, abstractmethod
from functools import cached_property

# Django imports
from django.db.models import Exists, OuterRef, Q

# Module imports
from plane.app.permissions import ROLE
from plane.app.permissions.page import ProjectPagePermission, WorkspacePagePermission
from plane.app.serializers import (
    PageDetailSerializer,
    PageSerializer,
    WorkspacePageDetailSerializer,
    WorkspacePageSerializer,
)
from plane.db.models import Page, PageVersion, Project, ProjectMember, ProjectPage, Workspace, WorkspaceMember


class PageScope(ABC):
    """The pages one URL can reach, and the user's rights on them."""

    # What the scope's pages are called among the user's recent visits
    recent_visit_entity: str

    def __init__(self, user, slug, project_id=None):
        self.user = user
        self.slug = slug
        self.project_id = project_id

    @abstractmethod
    def pages(self):
        """Every page of the scope, whoever owns it. The permission class decides who reaches which."""

    @abstractmethod
    def visible_pages(self):
        """The pages of the scope that the user may list."""

    @abstractmethod
    def page_versions(self):
        """The versions of every page of the scope."""

    @property
    @abstractmethod
    def role(self):
        """The user's role where the pages live, or None."""

    @property
    @abstractmethod
    def serializer_context(self):
        """What the page serializer needs to attach a new page to the scope."""

    @abstractmethod
    def attach_copy(self, page):
        """Attach a duplicated page to the scope it was duplicated in, where the caller's access was checked."""

    def can_manage(self, page):
        """Whether the user may lock, archive, restore or delete the page: its owner or an admin."""
        return page.owned_by_id == self.user.id or self.role == ROLE.ADMIN.value


class ProjectPageScope(PageScope):
    """The pages linked to one project."""

    recent_visit_entity = "page"

    def pages(self):
        return Page.objects.filter(
            workspace__slug=self.slug,
            projects__id=self.project_id,
            project_pages__deleted_at__isnull=True,
        )

    def visible_pages(self):
        in_project = ProjectPage.objects.filter(page_id=OuterRef("id"), project_id=self.project_id)
        pages = (
            Page.objects.filter(workspace__slug=self.slug)
            .filter(
                projects__project_projectmember__member=self.user,
                projects__project_projectmember__is_active=True,
                projects__archived_at__isnull=True,
            )
            .filter(Q(owned_by=self.user) | Q(access=Page.PUBLIC_ACCESS))
            .filter(Exists(in_project))
        )
        return pages.filter(owned_by=self.user) if self._guest_sees_only_own_pages else pages

    @cached_property
    def _guest_sees_only_own_pages(self):
        return (
            self.role == ROLE.GUEST.value
            and not Project.objects.filter(pk=self.project_id, guest_view_all_features=True).exists()
        )

    @cached_property
    def role(self):
        return (
            ProjectMember.objects.filter(
                workspace__slug=self.slug, project_id=self.project_id, member=self.user, is_active=True
            )
            .values_list("role", flat=True)
            .first()
        )

    def page_versions(self):
        # Only an active link counts, so a page removed from the project is not read here (GHSA-g49r / GHSA-ghcr).
        # distinct() is a guard: the join must never make get() raise MultipleObjectsReturned.
        return PageVersion.objects.filter(
            workspace__slug=self.slug,
            page__project_pages__project_id=self.project_id,
            page__project_pages__deleted_at__isnull=True,
        ).distinct()

    @property
    def serializer_context(self):
        return {"project_id": self.project_id}

    def attach_copy(self, page):
        ProjectPage.objects.create(
            workspace_id=page.workspace_id,
            project_id=self.project_id,
            page_id=page.id,
            created_by_id=page.created_by_id,
            updated_by_id=page.updated_by_id,
        )


class WorkspacePageScope(PageScope):
    """The pages of the workspace wiki."""

    recent_visit_entity = "workspace_page"

    def pages(self):
        return Page.objects.filter(workspace__slug=self.slug, is_global=True)

    def visible_pages(self):
        return Page.wiki_pages_visible_to(self.user.id).filter(workspace__slug=self.slug)

    @cached_property
    def role(self):
        return (
            WorkspaceMember.objects.filter(workspace__slug=self.slug, member=self.user, is_active=True)
            .values_list("role", flat=True)
            .first()
        )

    def page_versions(self):
        return PageVersion.objects.filter(
            workspace__slug=self.slug, page__is_global=True, page__deleted_at__isnull=True
        )

    @cached_property
    def workspace(self):
        return Workspace.objects.get(slug=self.slug)

    @property
    def serializer_context(self):
        return {"workspace": self.workspace}

    def attach_copy(self, page):
        # The copy keeps is_global, its collection and its parent, and a wiki page needs no other link
        pass


class PageScopeMixin:
    """Gives a page view the scope its URL names."""

    scope_class: type[PageScope]

    @cached_property
    def scope(self):
        return self.scope_class(self.request.user, self.kwargs["slug"], self.kwargs.get("project_id"))

    def get_page(self, page_id):
        return self.scope.pages().get(pk=page_id)


class ProjectPageScopeMixin(PageScopeMixin):
    permission_classes = [ProjectPagePermission]
    scope_class = ProjectPageScope
    serializer_class = PageSerializer
    detail_serializer_class = PageDetailSerializer


class WorkspacePageScopeMixin(PageScopeMixin):
    permission_classes = [WorkspacePagePermission]
    scope_class = WorkspacePageScope
    serializer_class = WorkspacePageSerializer
    detail_serializer_class = WorkspacePageDetailSerializer
