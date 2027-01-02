# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""The connection a browser session has under way, between two visits to the provider."""

# Python imports
import secrets
import time

SESSION_KEY = "integration_connection"
# Long enough to create or pick an organization on the provider's side
MAX_AGE_SECONDS = 60 * 60


def new_state() -> str:
    return secrets.token_urlsafe(32)


def store_pending_connection(session, provider_key, workspace_slug, state, pending) -> None:
    session[SESSION_KEY] = {
        "provider": provider_key,
        "workspace_slug": workspace_slug,
        "state": state,
        "pending": pending,
        "expires_at": time.time() + MAX_AGE_SECONDS,
    }


def pop_pending_connection(session, provider_key, state) -> dict | None:
    """Return the connection ``state`` belongs to, and forget it: a state works once.

    A missing or wrong state leaves the stored connection in place for its own return.
    """
    connection = session.get(SESSION_KEY)
    if not connection or not state or connection["provider"] != provider_key:
        return None
    if not secrets.compare_digest(state.encode(), connection["state"].encode()):
        return None
    del session[SESSION_KEY]
    return connection if connection["expires_at"] > time.time() else None
