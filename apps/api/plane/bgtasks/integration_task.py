# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from celery import shared_task

# Module imports
from plane.integrations.registry import get_provider
from plane.integrations.services.deliveries import process_delivery
from plane.utils.exception_logger import log_exception


@shared_task
def process_integration_delivery(provider_key, delivery_pk, payload):
    """Apply an event that a provider sent to ``IntegrationWebhookEndpoint``."""
    try:
        process_delivery(get_provider(provider_key), delivery_pk, payload)
    except Exception as e:
        # The delivery is marked as failed: the provider can send it again
        log_exception(e)
