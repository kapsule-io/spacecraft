# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from plane.db.models import WorkspaceIntegration


class WorkspaceIntegrationSerializer(serializers.ModelSerializer):
    account_name = serializers.CharField(source="metadata.account_name", default="", read_only=True)
    account_avatar_url = serializers.CharField(source="metadata.account_avatar_url", default="", read_only=True)
    manage_url = serializers.CharField(source="metadata.manage_url", default="", read_only=True)

    class Meta:
        model = WorkspaceIntegration
        fields = ["id", "account_name", "account_avatar_url", "manage_url", "created_at"]
        read_only_fields = fields
