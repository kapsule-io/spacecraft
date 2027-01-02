# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import logging

# Third party imports
import requests

# Module imports
from plane.integrations.exceptions import IntegrationError

logger = logging.getLogger("plane.exception")

TOKEN_URL = "https://github.com/login/oauth/access_token"
API_URL = "https://api.github.com"
TIMEOUT_SECONDS = 10


class GitHubClient:
    """The GitHub endpoints the connection uses. Never logs a code, a secret or a token."""

    def exchange_code(self, client_id, client_secret, code, code_verifier, redirect_uri) -> str:
        """Trade an authorization code for the user's access token."""
        data = self._send(
            "POST",
            TOKEN_URL,
            headers={"Accept": "application/json"},
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "code_verifier": code_verifier,
                "redirect_uri": redirect_uri,
            },
        )
        # GitHub answers 200 with an "error" key when it refuses the code
        token = data.get("access_token")
        if not token:
            logger.warning("GitHub refused an authorization code: %s", data.get("error"))
            raise IntegrationError("authorization_failed")
        return token

    def list_user_installations(self, token) -> list[dict]:
        """Installations of this GitHub App that the user can access."""
        data = self._send(
            "GET",
            f"{API_URL}/user/installations",
            headers={
                "Accept": "application/vnd.github+json",
                "Authorization": f"Bearer {token}",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            params={"per_page": 100},
        )
        return data.get("installations") or []

    def _send(self, method, url, **kwargs) -> dict:
        try:
            response = requests.request(method, url, timeout=TIMEOUT_SECONDS, allow_redirects=False, **kwargs)
            response.raise_for_status()
            data = response.json()
        except requests.RequestException as error:
            status_code = error.response.status_code if error.response is not None else None
            logger.warning("GitHub request failed: %s %s (status %s)", method, url, status_code)
            raise IntegrationError("provider_unavailable") from None
        if not isinstance(data, dict):
            raise IntegrationError("provider_unavailable")
        return data
