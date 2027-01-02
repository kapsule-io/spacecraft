# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import transaction

# Module imports
from plane.db.models import IntegrationDelivery, WorkspaceIntegration
from plane.integrations.events import AccountRemoved, IntegrationEvent, PullRequestUpdate
from plane.integrations.provider import IntegrationProvider
from plane.integrations.services.connections import disconnect
from plane.integrations.services.pull_requests import apply_pull_request

_HANDLERS = {
    PullRequestUpdate: apply_pull_request,
    AccountRemoved: lambda connection, _event: disconnect(connection),
}


def record_delivery(provider: IntegrationProvider, delivery_id: str, event: str) -> IntegrationDelivery:
    """The trace of what the provider sent, which is the existing one when it sends it again."""
    delivery, _ = IntegrationDelivery.objects.get_or_create(
        provider=provider.key, delivery_id=delivery_id, defaults={"event": event}
    )
    return delivery


def process_delivery(provider: IntegrationProvider, delivery_pk, payload: dict):
    """Apply a delivery once, whole or not at all. One that failed can be processed again."""
    try:
        with transaction.atomic():
            delivery = IntegrationDelivery.objects.select_for_update().get(pk=delivery_pk)
            if delivery.is_done:
                return
            event = provider.translate_event(delivery.event, payload)
            is_applied = event is not None and _apply(provider, event)
            delivery.status = delivery.Status.PROCESSED if is_applied else delivery.Status.IGNORED
            delivery.error = ""
            delivery.save(update_fields=["status", "error", "updated_at"])
    except Exception as error:
        # The type only: a message can quote the payload, which we do not keep
        IntegrationDelivery.objects.filter(pk=delivery_pk).update(
            status=IntegrationDelivery.Status.FAILED, error=type(error).__name__
        )
        raise


def _apply(provider, event: IntegrationEvent) -> bool:
    """False when no workspace is connected to the account."""
    connection = (
        WorkspaceIntegration.objects.select_for_update(of=("self",))
        .select_related("actor")
        .filter(integration__provider=provider.key, external_id=event.account_id)
        .first()
    )
    if connection is None:
        return False
    _HANDLERS[type(event)](connection, event)
    return True
