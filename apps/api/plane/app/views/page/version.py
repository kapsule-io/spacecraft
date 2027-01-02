# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from ..base import BaseAPIView
from plane.app.serializers import PageVersionSerializer, PageVersionDetailSerializer
from .scope import ProjectPageScopeMixin, WorkspacePageScopeMixin


class PageVersionEndpoint(ProjectPageScopeMixin, BaseAPIView):
    def get(self, request, slug, page_id, project_id=None, pk=None):
        # Check if pk is provided
        if pk:
            page_version = self.scope.page_versions().get(page_id=page_id, pk=pk)
            # Serialize the page version
            serializer = PageVersionDetailSerializer(page_version)
            return Response(serializer.data, status=status.HTTP_200_OK)
        page_versions = self.scope.page_versions().filter(page_id=page_id)
        # Serialize the page versions
        serializer = PageVersionSerializer(page_versions, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class WorkspacePageVersionEndpoint(WorkspacePageScopeMixin, PageVersionEndpoint):
    pass
