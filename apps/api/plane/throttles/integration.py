# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Module imports
from plane.throttles.client import ClientAnonRateThrottle


class IntegrationWebhookRateThrottle(ClientAnonRateThrottle):
    """A provider sends the events of a whole account from a few addresses, far above the default limit."""

    scope = "integration_webhook"
    rate = "600/minute"
