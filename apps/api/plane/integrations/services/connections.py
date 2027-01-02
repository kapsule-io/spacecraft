# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import uuid
from urllib.parse import urlparse

# Django imports
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import IntegrityError, transaction

# Module imports
from plane.db.models import BotTypeEnum, Integration, User, WorkspaceIntegration
from plane.integrations.exceptions import IntegrationError
from plane.integrations.provider import ConnectedAccount, IntegrationProvider


def get_connections(workspace_slug):
    return WorkspaceIntegration.objects.filter(workspace__slug=workspace_slug).select_related("integration")


def connect_workspace(workspace, provider: IntegrationProvider, account: ConnectedAccount) -> WorkspaceIntegration:
    """Link the workspace to the account. Raises ``IntegrationError`` when either one is taken."""
    integration, _ = Integration.objects.get_or_create(provider=provider.key, defaults={"title": provider.title})
    connections = WorkspaceIntegration.objects.filter(integration=integration)
    if connections.filter(workspace=workspace).exists():
        raise IntegrationError("already_connected")
    if connections.filter(external_id=account.external_id).exists():
        raise IntegrationError("account_already_connected")

    try:
        with transaction.atomic():
            return WorkspaceIntegration.objects.create(
                workspace=workspace,
                integration=integration,
                actor=_get_or_create_bot(workspace, provider),
                external_id=account.external_id,
                metadata={
                    "account_name": account.name,
                    "account_avatar_url": account.avatar_url,
                    "manage_url": account.manage_url,
                },
            )
    except IntegrityError:
        # Someone else connected one of the two since the checks above
        raise IntegrationError("already_connected") from None


def disconnect(connection: WorkspaceIntegration):
    """Forget the account. Its state mappings go with it, the links on the work items stay."""
    connection.delete()


def _get_or_create_bot(workspace, provider):
    """The user that signs what the provider changes. A workspace keeps it across connections."""
    username = f"bot_{provider.key}_{workspace.id}"
    host = urlparse(settings.WEB_URL or "").hostname or "localhost"
    bot, _ = User.objects.get_or_create(
        username=username,
        defaults={
            "display_name": provider.title,
            "first_name": provider.title,
            "is_bot": True,
            "bot_type": BotTypeEnum.INTEGRATION,
            "email": f"{username}@{host}",
            "password": make_password(uuid.uuid4().hex),
            "is_password_autoset": True,
        },
    )
    return bot
