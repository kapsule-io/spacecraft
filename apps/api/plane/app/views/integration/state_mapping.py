# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.shortcuts import get_object_or_404

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import ProjectStateMappingSerializer
from plane.db.models import Project
from plane.integrations.services.connections import get_connections
from plane.integrations.services.state_mappings import get_state_mappings, replace_state_mappings
from ..base import BaseAPIView


class IntegrationStateMappingsEndpoint(BaseAPIView):
    """The state each project gives its work items when their pull requests change.

    A workspace admin only reads and writes those of the projects they belong to, as
    anywhere else: a secret project stays secret.
    """

    def _get_connection(self, slug, provider_key):
        return get_object_or_404(get_connections(slug), integration__provider=provider_key)

    def _get_projects(self, request, slug):
        return Project.objects.filter(
            workspace__slug=slug,
            archived_at__isnull=True,
            project_projectmember__member=request.user,
            project_projectmember__is_active=True,
            project_projectmember__deleted_at__isnull=True,
        )

    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def get(self, request, slug, provider_key):
        connection = self._get_connection(slug, provider_key)
        mappings = get_state_mappings(connection, self._get_projects(request, slug).values("id"))
        return Response(
            [{"project_id": project_id, "states": states} for project_id, states in mappings.items()],
            status=status.HTTP_200_OK,
        )

    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def put(self, request, slug, provider_key, project_id):
        """Replace the whole mapping of the project."""
        connection = self._get_connection(slug, provider_key)
        project = get_object_or_404(self._get_projects(request, slug), pk=project_id)
        serializer = ProjectStateMappingSerializer(data=request.data, context={"project_id": project.id})
        serializer.is_valid(raise_exception=True)
        replace_state_mappings(connection, project, serializer.validated_data["states"])
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def delete(self, request, slug, provider_key, project_id):
        connection = self._get_connection(slug, provider_key)
        project = get_object_or_404(self._get_projects(request, slug), pk=project_id)
        replace_state_mappings(connection, project, {})
        return Response(status=status.HTTP_204_NO_CONTENT)
