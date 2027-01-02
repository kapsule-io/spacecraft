# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Connecting a workspace to GitHub: the redirections, what is trusted, and who may do it."""

from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import pytest
import requests
from rest_framework import status
from rest_framework.test import APIClient

from plane.db.models import User, Workspace, WorkspaceIntegration, WorkspaceMember
from plane.integrations.services.pending_connection import MAX_AGE_SECONDS, SESSION_KEY

REQUEST = "plane.integrations.github.client.requests.request"
CALLBACK = "/api/integrations/github/callback/"


def _list_url(workspace):
    return f"/api/workspaces/{workspace.slug}/integrations/"


def _connection_url(workspace):
    return f"{_list_url(workspace)}github/"


def _query(url):
    return {key: values[0] for key, values in parse_qs(urlparse(url).query).items()}


def _installation(pk=42, login="kapsule"):
    return {
        "id": pk,
        "account": {"login": login, "avatar_url": "https://avatars.example.com/1"},
        "html_url": f"https://github.com/organizations/{login}/settings/installations/{pk}",
    }


class FakeGitHub:
    """Answers the two requests the connection makes, and keeps them."""

    def __init__(self, installations=(), token_response=None):
        self.installations = list(installations)
        self.token_response = token_response or {"access_token": "user-token"}
        self.calls = []

    def __call__(self, method, url, **kwargs):
        self.calls.append((method, url, kwargs))
        response = requests.Response()
        response.status_code = 200
        body = self.token_response if url.endswith("/access_token") else {"installations": self.installations}
        response.json = lambda: body
        return response


@pytest.fixture(autouse=True)
def github_app(monkeypatch, settings):
    settings.SKIP_ENV_VAR = False
    settings.APP_BASE_URL = "http://app.test"
    monkeypatch.setenv("GITHUB_APP_NAME", "spacecraft-app")
    monkeypatch.setenv("GITHUB_APP_CLIENT_ID", "client-id")
    monkeypatch.setenv("GITHUB_APP_CLIENT_SECRET", "client-secret")
    monkeypatch.setenv("GITHUB_APP_WEBHOOK_SECRET", "webhook-secret")


@pytest.fixture
def browser(create_user):
    """A signed-in browser: the callback reads the session, which force_authenticate skips."""
    client = APIClient()
    client.force_login(create_user)
    return client


@pytest.fixture
def other_workspace(create_user):
    workspace = Workspace.objects.create(name="Other", slug="other", owner=create_user)
    WorkspaceMember.objects.create(workspace=workspace, member=create_user, role=20)
    return workspace


def _start(browser, workspace):
    response = browser.post(_connection_url(workspace))
    assert response.status_code == status.HTTP_200_OK
    return response.json()["redirect_url"]


def _connect(browser, workspace, github):
    state = _query(_start(browser, workspace))["state"]
    with patch(REQUEST, github):
        return browser.get(CALLBACK, {"code": "the-code", "state": state})


def _result(response):
    """What the settings are told: nothing when the workspace is connected, an error otherwise."""
    assert response.status_code == status.HTTP_302_FOUND
    assert "/settings/integrations/github/" in response.url, response.url
    return _query(response.url)


@pytest.mark.contract
@pytest.mark.django_db
class TestConnect:
    def test_starts_with_a_protected_authorization(self, browser, workspace):
        url = _start(browser, workspace)

        assert url.startswith("https://github.com/login/oauth/authorize?")
        query = _query(url)
        assert query["client_id"] == "client-id"
        assert query["redirect_uri"] == f"http://testserver{CALLBACK}"
        assert query["code_challenge_method"] == "S256"
        pending = browser.session[SESSION_KEY]
        assert query["state"] == pending["state"]
        # The verifier stays on the server
        assert pending["pending"]["code_verifier"] not in url

    def test_connects_the_only_installation(self, browser, workspace, create_user):
        github = FakeGitHub([_installation()])

        response = _connect(browser, workspace, github)

        assert response.url == f"http://app.test/{workspace.slug}/settings/integrations/github/"
        connection = WorkspaceIntegration.objects.get(workspace=workspace)
        assert connection.external_id == "42"
        assert connection.actor.is_bot is True
        assert connection.created_by == create_user
        # The user's token only served the check
        assert "user-token" not in str(connection.metadata) + str(connection.config)
        token_request = github.calls[0][2]["data"]
        assert token_request["code"] == "the-code"
        assert token_request["code_verifier"]

        listed = browser.get(_list_url(workspace)).json()
        assert listed[0]["provider"] == "github"
        assert listed[0]["is_configured"] is True
        assert listed[0]["connection"]["account_name"] == "kapsule"

    def test_sends_to_the_installation_page_then_verifies_the_installation(self, browser, workspace):
        # Nothing is installed yet
        response = _connect(browser, workspace, FakeGitHub([]))
        assert response.url.startswith("https://github.com/apps/spacecraft-app/installations/new?state=")

        # The returned installation is not trusted: the user authorizes again
        response = browser.get(CALLBACK, {"installation_id": "42", "state": _query(response.url)["state"]})
        assert response.url.startswith("https://github.com/login/oauth/authorize?")
        assert not WorkspaceIntegration.objects.exists()

        with patch(REQUEST, FakeGitHub([_installation(7, "someone"), _installation(42)])):
            response = browser.get(CALLBACK, {"code": "second", "state": _query(response.url)["state"]})

        assert _result(response) == {}
        assert WorkspaceIntegration.objects.get().external_id == "42"

    def test_refuses_a_forged_installation(self, browser, workspace):
        response = _connect(browser, workspace, FakeGitHub([]))
        response = browser.get(CALLBACK, {"installation_id": "999", "state": _query(response.url)["state"]})
        with patch(REQUEST, FakeGitHub([_installation(42)])):
            response = browser.get(CALLBACK, {"code": "second", "state": _query(response.url)["state"]})

        assert _result(response) == {"error": "installation_not_found"}
        assert not WorkspaceIntegration.objects.exists()

    def test_reports_an_installation_an_owner_must_approve(self, browser, workspace):
        response = _connect(browser, workspace, FakeGitHub([]))
        response = browser.get(CALLBACK, {"setup_action": "request", "state": _query(response.url)["state"]})

        assert _result(response) == {"error": "installation_pending_approval"}

    @pytest.mark.parametrize("state", [None, "", "wrong", "é"])
    def test_ignores_a_return_without_the_right_state(self, browser, workspace, state):
        _start(browser, workspace)
        github = FakeGitHub([_installation()])

        with patch(REQUEST, github):
            response = browser.get(CALLBACK, {"code": "c", **({} if state is None else {"state": state})})

        assert response.url == "http://app.test"
        assert github.calls == []
        assert not WorkspaceIntegration.objects.exists()

    def test_a_state_works_once(self, browser, workspace):
        state = _query(_start(browser, workspace))["state"]
        with patch(REQUEST, FakeGitHub([_installation()])):
            browser.get(CALLBACK, {"code": "c", "state": state})
            response = browser.get(CALLBACK, {"code": "c", "state": state})

        assert response.url == "http://app.test"

    def test_a_state_expires(self, browser, workspace):
        state = _query(_start(browser, workspace))["state"]
        session = browser.session
        session[SESSION_KEY] = {
            **session[SESSION_KEY],
            "expires_at": session[SESSION_KEY]["expires_at"] - MAX_AGE_SECONDS - 1,
        }
        session.save()

        assert browser.get(CALLBACK, {"code": "c", "state": state}).url == "http://app.test"

    def test_a_state_belongs_to_one_browser(self, browser, workspace, create_user):
        state = _query(_start(browser, workspace))["state"]
        other_browser = APIClient()
        other_browser.force_login(create_user)

        assert other_browser.get(CALLBACK, {"code": "c", "state": state}).url == "http://app.test"

    def test_checks_the_role_again_on_return(self, browser, workspace, create_user):
        state = _query(_start(browser, workspace))["state"]
        WorkspaceMember.objects.filter(workspace=workspace, member=create_user).update(role=15)
        github = FakeGitHub([_installation()])

        with patch(REQUEST, github):
            response = browser.get(CALLBACK, {"code": "c", "state": state})

        assert _result(response) == {"error": "not_allowed"}
        assert github.calls == []

    def test_reports_a_refusal_by_the_user(self, browser, workspace):
        state = _query(_start(browser, workspace))["state"]

        response = browser.get(CALLBACK, {"error": "access_denied", "state": state})

        assert _result(response) == {"error": "access_denied"}

    def test_reports_a_code_github_refuses(self, browser, workspace):
        github = FakeGitHub(token_response={"error": "bad_verification_code"})

        assert _result(_connect(browser, workspace, github)) == {"error": "authorization_failed"}

    def test_reports_an_unreachable_github(self, browser, workspace):
        def unreachable(*_args, **_kwargs):
            raise requests.ConnectionError

        assert _result(_connect(browser, workspace, unreachable)) == {"error": "provider_unavailable"}

    def test_an_installation_feeds_one_workspace(self, browser, workspace, other_workspace):
        _connect(browser, workspace, FakeGitHub([_installation()]))

        response = _connect(browser, other_workspace, FakeGitHub([_installation()]))

        assert _result(response) == {"error": "account_already_connected"}
        assert WorkspaceIntegration.objects.get().workspace == workspace

    def test_refuses_a_second_connection(self, browser, workspace):
        _connect(browser, workspace, FakeGitHub([_installation()]))

        response = browser.post(_connection_url(workspace))

        assert response.status_code == status.HTTP_409_CONFLICT

    @pytest.mark.parametrize("key", ["GITHUB_APP_CLIENT_SECRET", "GITHUB_APP_WEBHOOK_SECRET"])
    def test_refuses_without_credentials(self, browser, workspace, monkeypatch, key):
        monkeypatch.setenv(key, "")

        response = browser.post(_connection_url(workspace))

        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert browser.get(_list_url(workspace)).json()[0]["is_configured"] is False

    def test_unknown_provider(self, browser, workspace):
        response = browser.post(f"{_list_url(workspace)}unknown/")
        assert response.status_code == status.HTTP_404_NOT_FOUND
        assert browser.get("/api/integrations/unknown/callback/").url == "http://app.test"


@pytest.mark.contract
@pytest.mark.django_db
class TestDisconnect:
    def test_disconnects_then_connects_again(self, browser, workspace):
        _connect(browser, workspace, FakeGitHub([_installation()]))
        bot = WorkspaceIntegration.objects.get().actor

        response = browser.delete(_connection_url(workspace))

        assert response.status_code == status.HTTP_204_NO_CONTENT
        assert browser.get(_list_url(workspace)).json()[0]["connection"] is None
        assert _result(_connect(browser, workspace, FakeGitHub([_installation()]))) == {}
        assert WorkspaceIntegration.objects.get().actor == bot

    def test_leaves_another_workspace_connected(self, browser, workspace, other_workspace):
        _connect(browser, other_workspace, FakeGitHub([_installation()]))

        response = browser.delete(_connection_url(workspace))

        assert response.status_code == status.HTTP_404_NOT_FOUND
        assert WorkspaceIntegration.objects.filter(workspace=other_workspace).exists()


@pytest.mark.contract
@pytest.mark.django_db
class TestPermissions:
    @pytest.mark.parametrize("role", [15, 5, None])
    def test_only_workspace_admins(self, workspace, role):
        user = User.objects.create(email="someone@example.com", username="someone")
        if role:
            WorkspaceMember.objects.create(workspace=workspace, member=user, role=role)
        client = APIClient()
        client.force_login(user)

        assert client.get(_list_url(workspace)).status_code == status.HTTP_403_FORBIDDEN
        assert client.post(_connection_url(workspace)).status_code == status.HTTP_403_FORBIDDEN
        assert client.delete(_connection_url(workspace)).status_code == status.HTTP_403_FORBIDDEN

    def test_signed_out(self, workspace):
        assert APIClient().get(_list_url(workspace)).status_code == status.HTTP_401_UNAUTHORIZED
