# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views import (
    IntegrationCallbackEndpoint,
    IntegrationConnectionEndpoint,
    IntegrationsEndpoint,
    IntegrationStateMappingsEndpoint,
    IntegrationWebhookEndpoint,
)


urlpatterns = [
    path("workspaces/<str:slug>/integrations/", IntegrationsEndpoint.as_view(), name="integrations"),
    path(
        "workspaces/<str:slug>/integrations/<str:provider_key>/",
        IntegrationConnectionEndpoint.as_view(),
        name="integration-connection",
    ),
    path(
        "workspaces/<str:slug>/integrations/<str:provider_key>/state-mappings/",
        IntegrationStateMappingsEndpoint.as_view(http_method_names=["get"]),
        name="integration-state-mappings",
    ),
    path(
        "workspaces/<str:slug>/integrations/<str:provider_key>/state-mappings/<uuid:project_id>/",
        IntegrationStateMappingsEndpoint.as_view(http_method_names=["put", "delete"]),
        name="integration-project-state-mapping",
    ),
    path(
        "integrations/<str:provider_key>/callback/",
        IntegrationCallbackEndpoint.as_view(),
        name="integration-callback",
    ),
    path(
        "integrations/<str:provider_key>/webhook/",
        IntegrationWebhookEndpoint.as_view(),
        name="integration-webhook",
    ),
]
