# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Module imports
from plane.integrations.github.provider import GitHubProvider
from plane.integrations.provider import IntegrationProvider

_PROVIDERS: dict[str, IntegrationProvider] = {provider.key: provider for provider in (GitHubProvider(),)}


def get_providers() -> list[IntegrationProvider]:
    return list(_PROVIDERS.values())


def get_provider(key: str) -> IntegrationProvider | None:
    return _PROVIDERS.get(key)
