# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import base64
import hashlib
import hmac
import json
import os
import secrets
from urllib.parse import quote, urlencode

# Module imports
from plane.integrations.exceptions import IntegrationError
from plane.integrations.github.client import GitHubClient
from plane.integrations.github.events import translate
from plane.integrations.provider import ConnectedAccount, IntegrationProvider, Redirection, SignedEvent
from plane.license.utils.instance_value import get_configuration_value

AUTHORIZE_URL = "https://github.com/login/oauth/authorize"


class GitHubProvider(IntegrationProvider):
    """Connects a workspace to an installation of the instance's GitHub App.

    The user authorizes first, which shows the installations they can access:

    - one installation: it is the account;
    - none, or several: they go to the app's installation page and come back with an
      ``installation_id``. Anyone can forge that id, so they authorize once more and it has to
      be among the installations they can access.

    Authorizing first also covers an app that is already installed: its installation page has
    nothing to save then, so GitHub would never send the user back.

    The user's token only serves that check. It is not stored.
    """

    key = "github"
    title = "GitHub"

    def __init__(self, client=None):
        self.client = client or GitHubClient()

    def is_configured(self):
        return all(self._credentials()) and bool(self._webhook_secret())

    def begin_connection(self, state, redirect_uri):
        return self._authorize(state, redirect_uri)

    def resume_connection(self, params, pending, state, redirect_uri):
        # Where the user comes back from is read from what we stored, not from the URL
        code_verifier = pending.get("code_verifier")
        if code_verifier is None:
            return self._resume_from_installation(params, state, redirect_uri)

        if not params.get("code"):
            raise IntegrationError(
                "access_denied" if params.get("error") == "access_denied" else "authorization_failed"
            )
        _, client_id, client_secret = self._credentials()
        token = self.client.exchange_code(client_id, client_secret, params["code"], code_verifier, redirect_uri)
        installations = self.client.list_user_installations(token)

        installation_id = pending.get("installation_id")
        if installation_id is not None:
            installations = [item for item in installations if str(item.get("id")) == installation_id]
            if not installations:
                raise IntegrationError("installation_not_found")
        if len(installations) == 1:
            return self._account(installations[0])
        return self._install(state)

    def read_event(self, headers, body):
        secret = self._webhook_secret()
        # Anyone can sign with an empty secret
        if not secret:
            raise IntegrationError("not_configured")
        expected = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
        # Compared as bytes: a header can hold characters that compare_digest refuses in a str
        if not hmac.compare_digest(expected.encode(), headers.get("X-Hub-Signature-256", "").encode()):
            raise IntegrationError("invalid_signature")

        delivery_id = headers.get("X-GitHub-Delivery")
        name = headers.get("X-GitHub-Event")
        try:
            payload = json.loads(body)
        except ValueError:
            payload = None
        if not delivery_id or not name or not isinstance(payload, dict):
            raise IntegrationError("invalid_payload")
        return SignedEvent(delivery_id=delivery_id, name=name, payload=payload)

    def translate_event(self, name, payload):
        return translate(name, payload)

    def _resume_from_installation(self, params, state, redirect_uri):
        installation_id = params.get("installation_id")
        if installation_id:
            return self._authorize(state, redirect_uri, installation_id=installation_id)
        # A member who cannot install the app asked an owner of the organization to do it
        if params.get("setup_action") == "request":
            raise IntegrationError("installation_pending_approval")
        raise IntegrationError("installation_not_found")

    def _authorize(self, state, redirect_uri, **pending):
        _, client_id, _ = self._credentials()
        code_verifier = secrets.token_urlsafe(64)
        digest = hashlib.sha256(code_verifier.encode()).digest()
        query = urlencode(
            {
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "state": state,
                "code_challenge": base64.urlsafe_b64encode(digest).rstrip(b"=").decode(),
                "code_challenge_method": "S256",
            }
        )
        return Redirection(url=f"{AUTHORIZE_URL}?{query}", pending={**pending, "code_verifier": code_verifier})

    def _install(self, state):
        app_name, _, _ = self._credentials()
        query = urlencode({"state": state})
        return Redirection(url=f"https://github.com/apps/{quote(app_name, safe='')}/installations/new?{query}")

    def _credentials(self):
        return self._configuration("GITHUB_APP_NAME", "GITHUB_APP_CLIENT_ID", "GITHUB_APP_CLIENT_SECRET")

    def _webhook_secret(self):
        """Empty when there is none, or when it can no longer be decrypted."""
        (secret,) = self._configuration("GITHUB_APP_WEBHOOK_SECRET")
        return secret

    def _configuration(self, *keys):
        return get_configuration_value([{"key": key, "default": os.environ.get(key, "")} for key in keys])

    def _account(self, installation):
        account = installation.get("account") or {}
        return ConnectedAccount(
            external_id=str(installation["id"]),
            name=account.get("login") or "",
            avatar_url=account.get("avatar_url") or "",
            manage_url=installation.get("html_url") or "",
        )
