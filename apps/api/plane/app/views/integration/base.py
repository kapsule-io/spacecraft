# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
from urllib.parse import urlencode

# Django imports
from django.http import HttpResponseRedirect
from django.urls import reverse
from django.views import View

# Third party imports
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import WorkspaceIntegrationSerializer
from plane.bgtasks.integration_task import process_integration_delivery
from plane.db.models import Workspace, WorkspaceMember
from plane.integrations.exceptions import IntegrationError
from plane.integrations.provider import Redirection
from plane.integrations.registry import get_provider, get_providers
from plane.integrations.services.connections import connect_workspace, disconnect, get_connections
from plane.integrations.services.deliveries import record_delivery
from plane.integrations.services.pending_connection import (
    new_state,
    pop_pending_connection,
    store_pending_connection,
)
from plane.throttles.integration import IntegrationWebhookRateThrottle
from plane.utils.host import base_host
from ..base import BaseAPIView


def _callback_uri(request, provider_key):
    return request.build_absolute_uri(reverse("integration-callback", kwargs={"provider_key": provider_key}))


class IntegrationsEndpoint(BaseAPIView):
    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def get(self, request, slug):
        connections = {item.integration.provider: item for item in get_connections(slug)}
        return Response(
            [
                {
                    "provider": provider.key,
                    "is_configured": provider.is_configured(),
                    "connection": WorkspaceIntegrationSerializer(connections[provider.key]).data
                    if provider.key in connections
                    else None,
                }
                for provider in get_providers()
            ],
            status=status.HTTP_200_OK,
        )


class IntegrationConnectionEndpoint(BaseAPIView):
    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def post(self, request, slug, provider_key):
        """Start a connection: the browser goes on to the returned URL."""
        provider = get_provider(provider_key)
        if provider is None:
            return Response({"error": "unknown_provider"}, status=status.HTTP_404_NOT_FOUND)
        if not provider.is_configured():
            return Response({"error": "not_configured"}, status=status.HTTP_400_BAD_REQUEST)
        if get_connections(slug).filter(integration__provider=provider_key).exists():
            return Response({"error": "already_connected"}, status=status.HTTP_409_CONFLICT)

        state = new_state()
        redirection = provider.begin_connection(state, _callback_uri(request, provider_key))
        store_pending_connection(request.session, provider_key, slug, state, redirection.pending)
        return Response({"redirect_url": redirection.url}, status=status.HTTP_200_OK)

    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def delete(self, request, slug, provider_key):
        """Forget the account. The provider's side is left to its owner."""
        disconnect(get_connections(slug).get(integration__provider=provider_key))
        return Response(status=status.HTTP_204_NO_CONTENT)


class IntegrationCallbackEndpoint(View):
    """Where the provider sends the browser back. It always answers with a redirection."""

    def get(self, request, provider_key):
        provider = get_provider(provider_key)
        connection = provider and pop_pending_connection(request.session, provider_key, request.GET.get("state"))
        # Nothing tells which workspace a forged, replayed or expired return is about
        if not connection:
            return HttpResponseRedirect(base_host(request=request, is_app=True))

        slug = connection["workspace_slug"]
        app_url = base_host(request=request, is_app=True).rstrip("/")
        settings_url = f"{app_url}/{slug}/settings/integrations/{provider.key}/"
        try:
            # The user may have signed out or lost the role while on the provider's pages
            if not self._is_workspace_admin(request.user, slug):
                raise IntegrationError("not_allowed")
            state = new_state()
            result = provider.resume_connection(
                params=request.GET.dict(),
                pending=connection["pending"],
                state=state,
                redirect_uri=_callback_uri(request, provider_key),
            )
            if isinstance(result, Redirection):
                store_pending_connection(request.session, provider_key, slug, state, result.pending)
                return HttpResponseRedirect(result.url)
            connect_workspace(Workspace.objects.get(slug=slug), provider, result)
        except IntegrationError as error:
            return HttpResponseRedirect(f"{settings_url}?{urlencode({'error': error.code})}")
        return HttpResponseRedirect(settings_url)

    def _is_workspace_admin(self, user, slug):
        return (
            user.is_authenticated
            and WorkspaceMember.objects.filter(
                member=user, workspace__slug=slug, role=ROLE.ADMIN.value, is_active=True
            ).exists()
        )


class IntegrationWebhookEndpoint(BaseAPIView):
    """Where the provider sends its events. The signature is what authenticates it.

    It answers before the event is applied: GitHub waits 10 seconds at most.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [IntegrationWebhookRateThrottle]

    ERROR_STATUSES = {
        "invalid_signature": status.HTTP_401_UNAUTHORIZED,
        "invalid_payload": status.HTTP_400_BAD_REQUEST,
        "not_configured": status.HTTP_503_SERVICE_UNAVAILABLE,
    }

    def post(self, request, provider_key):
        provider = get_provider(provider_key)
        if provider is None:
            return Response({"error": "unknown_provider"}, status=status.HTTP_404_NOT_FOUND)
        try:
            # The raw body: request.data would parse it before its signature is checked
            event = provider.read_event(request.headers, request.body)
        except IntegrationError as error:
            return Response({"error": error.code}, status=self.ERROR_STATUSES[error.code])

        delivery = record_delivery(provider, event.delivery_id, event.name)
        # One that failed, or that a stopped worker never took, goes back in the queue
        if not delivery.is_done:
            process_integration_delivery.apply_async(
                args=[provider.key, str(delivery.id), event.payload],
                # The worker logs its arguments: keep the payload out of them
                argsrepr=repr((provider.key, str(delivery.id))),
            )
        return Response(status=status.HTTP_202_ACCEPTED)
