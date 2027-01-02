# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import uuid

# Django imports
from django.db import models

# Module imports
from plane.db.models import BaseModel
from plane.db.mixins import AuditModel


class Integration(AuditModel):
    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, db_index=True, primary_key=True)
    title = models.CharField(max_length=400)
    provider = models.CharField(max_length=400, unique=True)
    network = models.PositiveIntegerField(default=1, choices=((1, "Private"), (2, "Public")))
    description = models.JSONField(default=dict)
    author = models.CharField(max_length=400, blank=True)
    webhook_url = models.TextField(blank=True)
    webhook_secret = models.TextField(blank=True)
    redirect_url = models.TextField(blank=True)
    metadata = models.JSONField(default=dict)
    verified = models.BooleanField(default=False)
    avatar_url = models.TextField(blank=True, null=True)

    def __str__(self):
        """Return provider of the integration"""
        return f"{self.provider}"

    class Meta:
        verbose_name = "Integration"
        verbose_name_plural = "Integrations"
        db_table = "integrations"
        ordering = ("-created_at",)


class WorkspaceIntegration(BaseModel):
    workspace = models.ForeignKey("db.Workspace", related_name="workspace_integrations", on_delete=models.CASCADE)
    # Bot user
    actor = models.ForeignKey("db.User", related_name="integrations", on_delete=models.CASCADE)
    integration = models.ForeignKey("db.Integration", related_name="integrated_workspaces", on_delete=models.CASCADE)
    # Only for a provider that calls Plane's own API
    api_token = models.ForeignKey(
        "db.APIToken", related_name="integrations", on_delete=models.CASCADE, null=True, blank=True
    )
    # The account on the provider's side, e.g. a GitHub App installation id
    external_id = models.CharField(max_length=255, null=True, blank=True)
    metadata = models.JSONField(default=dict)

    config = models.JSONField(default=dict)

    def __str__(self):
        """Return name of the integration and workspace"""
        return f"{self.workspace.name} <{self.integration.provider}>"

    class Meta:
        constraints = [
            # Only live rows count: a workspace can connect again after it disconnected
            models.UniqueConstraint(
                fields=["workspace", "integration"],
                condition=models.Q(deleted_at__isnull=True),
                name="workspace_integration_unique_when_deleted_at_null",
            ),
            # An external account feeds one workspace
            models.UniqueConstraint(
                fields=["integration", "external_id"],
                condition=models.Q(deleted_at__isnull=True),
                name="workspace_integration_unique_external_id_when_deleted_at_null",
            ),
        ]
        verbose_name = "Workspace Integration"
        verbose_name_plural = "Workspace Integrations"
        db_table = "workspace_integrations"
        ordering = ("-created_at",)
