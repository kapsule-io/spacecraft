# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""What GitHub sends: who is believed, what it changes on the work items, and what a repeated event does."""

import json
import uuid
from unittest.mock import patch

import pytest
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from plane.celery import app as celery_app
from plane.db.management.commands.send_github_event import build_payload, sign
from plane.db.models import (
    Integration,
    IntegrationDelivery,
    Issue,
    IssueActivity,
    IssueLink,
    Project,
    ProjectMember,
    PullRequestLink,
    PullRequestStateMapping,
    State,
    User,
    Workspace,
    WorkspaceIntegration,
    WorkspaceMember,
)

SECRET = "webhook-secret"
WEBHOOK = "/api/integrations/github/webhook/"
INSTALLATION = "42"
FORK = {"ref": "ALP-1", "repo": {"id": 999, "full_name": "stranger/repository"}}


@pytest.fixture(autouse=True)
def github_app(monkeypatch, settings):
    settings.SKIP_ENV_VAR = False
    settings.APP_BASE_URL = "http://app.test"
    monkeypatch.setenv("GITHUB_APP_WEBHOOK_SECRET", SECRET)
    # The throttle counts in the cache, which outlives a test
    cache.clear()


@pytest.fixture(autouse=True)
def tasks_run_at_once(monkeypatch):
    monkeypatch.setattr(celery_app.conf, "task_always_eager", True)


def _make_project(workspace, user, identifier="ALP"):
    project = Project.objects.create(name=identifier, identifier=identifier, workspace=workspace)
    ProjectMember.objects.create(project=project, member=user, role=20)
    for name, group in (
        ("Todo", "unstarted"),
        ("Doing", "started"),
        ("Review", "started"),
        ("Done", "completed"),
        ("Cancelled", "cancelled"),
    ):
        State.objects.create(name=name, group=group, color="#000000", project=project, default=name == "Todo")
    return project


def _state(project, name):
    return State.objects.get(project=project, name=name)


def _make_issue(project, state="Todo"):
    return Issue.objects.create(name="Work item", project=project, state=_state(project, state))


def _map(connection, project, **states):
    for event, name in states.items():
        PullRequestStateMapping.objects.create(
            connection=connection, project=project, event=event, state=_state(project, name)
        )


@pytest.fixture
def project(workspace, create_user):
    return _make_project(workspace, create_user)


@pytest.fixture
def connection(workspace, create_user):
    bot = User.objects.create(username="bot_github", email="bot_github@localhost", display_name="GitHub", is_bot=True)
    integration = Integration.objects.create(provider="github", title="GitHub")
    return WorkspaceIntegration.objects.create(
        workspace=workspace, integration=integration, actor=bot, external_id=INSTALLATION
    )


@pytest.fixture
def mapped(connection, project):
    _map(connection, project, draft="Todo", opened="Doing", review_requested="Review", merged="Done", closed="Todo")
    return connection


@pytest.fixture
def issue(project):
    """ALP-1"""
    return _make_issue(project)


@pytest.fixture
def send(django_capture_on_commit_callbacks):
    """Send a pull request event as GitHub does, and wait until it is applied."""

    def _send(action, minute=0, delivery=None, event="pull_request", payload=None, **pull_request):
        updated_at = f"2027-01-02T10:{minute:02d}:00Z"
        body = json.dumps(
            payload or build_payload(action, INSTALLATION, **{"updated_at": updated_at, **pull_request})
        ).encode()
        with django_capture_on_commit_callbacks(execute=True):
            return APIClient().post(
                WEBHOOK,
                data=body,
                content_type="application/json",
                headers={
                    "X-GitHub-Event": event,
                    "X-GitHub-Delivery": delivery or str(uuid.uuid4()),
                    "X-Hub-Signature-256": sign(body, SECRET),
                },
            )

    return _send


def _state_of(issue):
    return Issue.objects.get(pk=issue.pk).state.name


def _delivery_status():
    return IntegrationDelivery.objects.latest("created_at").status


@pytest.mark.contract
@pytest.mark.django_db
class TestSignature:
    def _post(self, signature, body=b"{}", **headers):
        if signature is not None:
            headers["X-Hub-Signature-256"] = signature
        return APIClient().post(
            WEBHOOK,
            data=body,
            content_type="application/json",
            headers={"X-GitHub-Event": "ping", "X-GitHub-Delivery": "1", **headers},
        )

    @pytest.mark.parametrize("signature", [None, "", "sha256=", "sha256=é", sign(b"{}", "other"), sign(b"{ }", SECRET)])
    def test_refuses_what_github_did_not_sign(self, signature):
        response = self._post(signature)

        assert response.status_code == status.HTTP_401_UNAUTHORIZED
        assert not IntegrationDelivery.objects.exists()

    def test_refuses_everything_without_a_secret(self, monkeypatch):
        monkeypatch.setenv("GITHUB_APP_WEBHOOK_SECRET", "")

        response = self._post(sign(b"{}", ""))

        assert response.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
        assert response.json() == {"error": "not_configured"}
        assert not IntegrationDelivery.objects.exists()

    @pytest.mark.parametrize("body", [b"", b"[]", b"payload=%7B%7D", b"\xff"])
    def test_refuses_a_signed_body_it_cannot_read(self, body):
        assert self._post(sign(body, SECRET), body).status_code == status.HTTP_400_BAD_REQUEST

    def test_accepts_an_event_it_does_not_use(self, django_capture_on_commit_callbacks):
        response = self._post(sign(b"{}", SECRET))

        assert response.status_code == status.HTTP_202_ACCEPTED
        assert _delivery_status() == "ignored"

    def test_unknown_provider(self):
        assert APIClient().post("/api/integrations/unknown/webhook/").status_code == status.HTTP_404_NOT_FOUND

    def test_takes_more_events_than_an_anonymous_client_may_send(self):
        statuses = {self._post(sign(b"{}", SECRET)).status_code for _ in range(40)}
        assert statuses == {status.HTTP_202_ACCEPTED}


@pytest.mark.contract
@pytest.mark.django_db
class TestPullRequest:
    def test_moves_the_work_item_and_links_it_once(self, mapped, issue, send):
        pull_request = {"title": "ALP-1: fix the login", "number": 7}

        send("opened", 0, **pull_request)
        assert _state_of(issue) == "Doing"
        send("review_requested", 1, **pull_request)
        assert _state_of(issue) == "Review"
        send("closed", 2, merged=True, delivery="last", **pull_request)
        send("closed", 2, merged=True, delivery="last", **pull_request)

        issue.refresh_from_db()
        assert issue.state.name == "Done"
        assert issue.completed_at is not None
        assert issue.updated_by == mapped.actor
        link = IssueLink.objects.get(issue=issue)
        assert link.url == "https://github.com/example/repository/pull/7"
        assert link.title == "ALP-1: fix the login"
        assert link.created_by == mapped.actor
        assert IntegrationDelivery.objects.filter(status="processed").count() == 3

    def test_leaves_a_trace_signed_by_the_bot(self, mapped, issue, send):
        send("opened", title="ALP-1")

        activities = IssueActivity.objects.filter(issue=issue, actor=mapped.actor)
        assert {(item.field, item.old_value, item.new_value) for item in activities} == {
            ("link", None, "https://github.com/example/repository/pull/1"),
            ("state", "Todo", "Doing"),
        }

    def test_tells_the_webhooks_of_the_workspace(self, mapped, issue, send):
        with patch("plane.bgtasks.webhook_task.webhook_activity.delay") as webhook_activity:
            send("opened", title="ALP-1")

        call = webhook_activity.call_args.kwargs
        assert (call["event"], call["field"], call["event_id"]) == ("issue", "state_id", str(issue.id))

    @pytest.mark.parametrize(
        "action,pull_request,state",
        [
            ("opened", {"draft": True}, "Todo"),
            ("converted_to_draft", {"draft": True}, "Todo"),
            ("ready_for_review", {}, "Doing"),
            ("reopened", {}, "Doing"),
            ("review_requested", {}, "Review"),
            ("closed", {"merged": True}, "Done"),
            ("closed", {"merged": False}, "Todo"),
            # These update the link, never the state
            ("edited", {}, "Backlog"),
            ("synchronize", {}, "Backlog"),
            ("review_requested", {"state": "closed"}, "Backlog"),
        ],
    )
    def test_state_of_each_event(self, mapped, project, send, action, pull_request, state):
        State.objects.create(name="Backlog", group="backlog", color="#000000", project=project)
        issue = _make_issue(project, "Backlog")

        send(action, title="ALP-1", **pull_request)

        assert _state_of(issue) == state
        assert IssueLink.objects.filter(issue=issue).count() == 1

    def test_reads_the_branch(self, mapped, issue, send):
        send("opened", title="Fix the login", branch="feature/alp-1_fix-login")
        assert _state_of(issue) == "Doing"

    def test_a_description_links_without_moving(self, mapped, issue, send):
        send("opened", title="Fix", body="Same cause as ALP-1")

        assert _state_of(issue) == "Todo"
        assert IssueLink.objects.filter(issue=issue).count() == 1

    def test_a_project_without_mapping_only_gets_the_link(self, connection, issue, send):
        send("opened", title="ALP-1")

        assert _state_of(issue) == "Todo"
        assert IssueLink.objects.filter(issue=issue).exists()

    def test_a_deleted_state_changes_nothing(self, mapped, project, issue, send):
        State.objects.filter(project=project, name="Doing").update(deleted_at=timezone.now())

        send("opened", title="ALP-1")

        assert _state_of(issue) == "Todo"
        assert _delivery_status() == "processed"

    def test_does_not_bring_back_a_cancelled_work_item(self, mapped, project, send):
        issue = _make_issue(project, "Cancelled")

        send("opened", title="ALP-1")

        assert _state_of(issue) == "Cancelled"
        assert IssueLink.objects.filter(issue=issue).exists()

    @pytest.mark.parametrize("field,value", [("archived_at", timezone.now().date()), ("is_draft", True)])
    def test_ignores_an_archived_or_draft_work_item(self, mapped, issue, send, field, value):
        Issue.objects.filter(pk=issue.pk).update(**{field: value})

        send("opened", title="ALP-1")

        assert _state_of(issue) == "Todo"
        assert not IssueLink.objects.exists()

    def test_leaves_the_same_identifier_of_another_workspace(self, mapped, issue, create_user, send):
        other_workspace = Workspace.objects.create(name="Other", slug="other", owner=create_user)
        other_issue = _make_issue(_make_project(other_workspace, create_user))

        send("opened", title="ALP-1")

        assert _state_of(issue) == "Doing"
        assert _state_of(other_issue) == "Todo"
        assert not IssueLink.objects.filter(issue=other_issue).exists()

    def test_ignores_an_account_nobody_connected(self, mapped, issue, send):
        send("opened", payload=build_payload("opened", "999", title="ALP-1"))

        assert _state_of(issue) == "Todo"
        assert _delivery_status() == "ignored"


@pytest.mark.contract
@pytest.mark.django_db
class TestTrust:
    """The repository can be public: a stranger can open a pull request that names any work item."""

    @pytest.mark.parametrize("head", [FORK, {"ref": "ALP-1", "repo": None}])
    @pytest.mark.parametrize("association", ["NONE", "CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR"])
    def test_ignores_a_stranger(self, mapped, issue, send, association, head):
        send("opened", title="ALP-1", head=head, author_association=association)

        assert _state_of(issue) == "Todo"
        assert not IssueLink.objects.exists()
        assert _delivery_status() == "ignored"

    def test_believes_a_member_with_a_fork(self, mapped, issue, send):
        send("opened", title="ALP-1", head=FORK, author_association="MEMBER")
        assert _state_of(issue) == "Doing"

    def test_believes_a_branch_of_the_repository(self, mapped, issue, send):
        # What GitHub says of a member who keeps their membership private
        send("opened", title="ALP-1", author_association="CONTRIBUTOR")
        assert _state_of(issue) == "Doing"


@pytest.mark.contract
@pytest.mark.django_db
class TestSeveralEvents:
    def test_ignores_an_event_older_than_the_last_one(self, mapped, issue, send):
        send("closed", 5, title="ALP-1", merged=True)
        send("opened", 1, title="ALP-1")

        assert _state_of(issue) == "Done"
        assert PullRequestLink.objects.get().status == "merged"

    def test_orders_events_of_the_same_second(self, mapped, issue, send):
        send("review_requested", 1, title="ALP-1")
        send("opened", 1, title="ALP-1")

        assert _state_of(issue) == "Review"

    def test_applies_an_event_that_an_edit_overtook(self, mapped, issue, send):
        send("edited", 2, title="ALP-1")
        send("opened", 1, title="ALP-1")

        assert _state_of(issue) == "Doing"

    def test_waits_for_the_last_open_pull_request(self, mapped, issue, send):
        send("opened", 0, title="ALP-1", number=1)
        send("opened", 1, title="ALP-1", number=2)

        send("closed", 2, title="ALP-1", number=1, merged=True)
        assert _state_of(issue) == "Doing"

        send("closed", 3, title="ALP-1", number=2, merged=True)
        assert _state_of(issue) == "Done"
        assert IssueLink.objects.filter(issue=issue).count() == 2

    def test_does_not_wait_for_a_pull_request_that_only_mentions_it(self, mapped, issue, send):
        send("opened", 0, title="ALP-1", number=1)
        send("opened", 1, title="Other", body="After ALP-1", number=2)

        send("closed", 2, title="ALP-1", number=1, merged=True)

        assert _state_of(issue) == "Done"

    def test_keeps_the_link_of_a_work_item_no_longer_named(self, mapped, issue, send):
        send("opened", 0, title="ALP-1")
        send("edited", 1, title="Fix")
        send("closed", 2, title="Fix", merged=True)

        assert IssueLink.objects.filter(issue=issue).count() == 1
        assert _state_of(issue) == "Doing"

    def test_follows_the_title(self, mapped, issue, send):
        send("opened", 0, title="ALP-1 before")
        send("edited", 1, title="ALP-1 after")

        assert IssueLink.objects.get(issue=issue).title == "ALP-1 after"

    def test_keeps_the_title_someone_wrote(self, mapped, issue, send, create_user):
        send("opened", 0, title="ALP-1 before")
        IssueLink.objects.filter(issue=issue).update(title="Mine", updated_by=create_user)

        send("edited", 1, title="ALP-1 after")

        assert IssueLink.objects.get(issue=issue).title == "Mine"

    def test_adopts_the_link_someone_added(self, mapped, project, issue, send, create_user):
        IssueLink.objects.create(
            project=project, issue=issue, url="https://github.com/example/repository/pull/1", title="Mine"
        )

        send("opened", title="ALP-1")

        assert IssueLink.objects.get(issue=issue).title == "Mine"
        assert _state_of(issue) == "Doing"

    def test_a_link_removed_by_hand_stays_removed(self, mapped, issue, send, django_capture_on_commit_callbacks):
        send("opened", 0, title="ALP-1")
        IssueLink.objects.get(issue=issue).delete()

        send("synchronize", 1, title="ALP-1")
        send("closed", 2, title="ALP-1", merged=True)

        assert not IssueLink.objects.filter(issue=issue).exists()
        assert _state_of(issue) == "Doing"

    def test_cuts_a_long_title(self, mapped, issue, send):
        send("opened", title="ALP-1 " + "é" * 300)
        assert len(IssueLink.objects.get(issue=issue).title) == 255


@pytest.mark.contract
@pytest.mark.django_db
class TestDelivery:
    def test_a_failed_delivery_changes_nothing_and_can_be_sent_again(self, mapped, issue, send):
        with patch("plane.integrations.services.pull_requests.change_state", side_effect=RuntimeError("secret")):
            response = send("opened", title="ALP-1", delivery="again")

        assert response.status_code == status.HTTP_202_ACCEPTED
        delivery = IntegrationDelivery.objects.get()
        assert (delivery.status, delivery.error) == ("failed", "RuntimeError")
        assert not IssueLink.objects.exists()

        send("opened", title="ALP-1", delivery="again")

        delivery.refresh_from_db()
        assert (delivery.status, delivery.error) == ("processed", "")
        assert _state_of(issue) == "Doing"

    def test_reports_a_payload_it_does_not_understand(self, mapped, send):
        send("opened", payload={"action": "opened"})
        assert IntegrationDelivery.objects.get().error == "KeyError"

    def test_uninstalling_on_github_disconnects(self, mapped, issue, send):
        send("deleted", event="installation", payload={"action": "deleted", "installation": {"id": int(INSTALLATION)}})
        assert not WorkspaceIntegration.objects.exists()
        assert not PullRequestStateMapping.objects.exists()

        send("opened", title="ALP-1")
        assert _state_of(issue) == "Todo"

    @pytest.mark.parametrize("action", ["created", "suspend", "new_permissions_accepted"])
    def test_other_installation_events_keep_the_connection(self, mapped, send, action):
        send(action, event="installation", payload={"action": action, "installation": {"id": int(INSTALLATION)}})
        assert WorkspaceIntegration.objects.exists()


@pytest.mark.contract
@pytest.mark.django_db
class TestSendGitHubEventCommand:
    def test_sends_an_event_the_api_accepts(self, mapped, issue, workspace, django_capture_on_commit_callbacks):
        def post(url, data, headers, timeout):
            assert url == f"http://localhost:8000{WEBHOOK}"
            response = APIClient().post(
                WEBHOOK,
                data=data,
                content_type=headers.pop("Content-Type"),
                headers=headers,
            )
            return response

        with patch("plane.db.management.commands.send_github_event.requests.post", post):
            with django_capture_on_commit_callbacks(execute=True):
                call_command("send_github_event", workspace.slug, "opened", title="ALP-1")

        assert _state_of(issue) == "Doing"

    def test_needs_a_connection(self, workspace):
        with pytest.raises(CommandError):
            call_command("send_github_event", workspace.slug, "opened")


@pytest.mark.contract
@pytest.mark.django_db
class TestStateMappings:
    def _url(self, workspace, project=None):
        url = f"/api/workspaces/{workspace.slug}/integrations/github/state-mappings/"
        return f"{url}{project.id}/" if project else url

    def test_saves_reads_and_deletes(self, session_client, workspace, connection, project):
        states = {"opened": str(_state(project, "Doing").id), "merged": str(_state(project, "Done").id)}

        response = session_client.put(self._url(workspace, project), {"states": states}, format="json")
        assert response.status_code == status.HTTP_204_NO_CONTENT
        assert session_client.get(self._url(workspace)).json() == [{"project_id": str(project.id), "states": states}]

        # What is left out is no longer mapped
        states.pop("opened")
        session_client.put(self._url(workspace, project), {"states": states}, format="json")
        assert session_client.get(self._url(workspace)).json() == [{"project_id": str(project.id), "states": states}]

        response = session_client.delete(self._url(workspace, project))
        assert response.status_code == status.HTTP_204_NO_CONTENT
        assert session_client.get(self._url(workspace)).json() == []

    def test_refuses_a_state_of_another_project(self, session_client, workspace, connection, project, create_user):
        other = _make_project(workspace, create_user, "BET")

        for states in (
            {"opened": str(_state(other, "Doing").id)},
            {"opened": str(uuid.uuid4())},
            {"opened": "nope"},
            {"unknown": str(_state(project, "Doing").id)},
            None,
        ):
            response = session_client.put(self._url(workspace, project), {"states": states}, format="json")
            assert response.status_code == status.HTTP_400_BAD_REQUEST, states
        assert not PullRequestStateMapping.objects.exists()

    def test_refuses_a_project_of_another_workspace(self, session_client, workspace, connection, create_user):
        other_workspace = Workspace.objects.create(name="Other", slug="other", owner=create_user)
        other = _make_project(other_workspace, create_user)

        response = session_client.put(self._url(workspace, other), {"states": {}}, format="json")

        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_hides_a_project_the_admin_does_not_belong_to(
        self, session_client, workspace, mapped, project, create_user
    ):
        ProjectMember.objects.filter(project=project, member=create_user).update(is_active=False)

        assert session_client.get(self._url(workspace)).json() == []
        for method in (session_client.put, session_client.delete):
            response = method(self._url(workspace, project), {"states": {}}, format="json")
            assert response.status_code == status.HTTP_404_NOT_FOUND
        assert PullRequestStateMapping.objects.count() == 5

    def test_needs_a_connection(self, session_client, workspace, project):
        assert session_client.get(self._url(workspace)).status_code == status.HTTP_404_NOT_FOUND

    @pytest.mark.parametrize("role", [15, 5])
    def test_is_for_workspace_admins(self, session_client, workspace, mapped, project, create_user, role):
        WorkspaceMember.objects.filter(workspace=workspace, member=create_user).update(role=role)

        responses = [
            session_client.get(self._url(workspace)),
            session_client.put(self._url(workspace, project), {"states": {}}, format="json"),
            session_client.delete(self._url(workspace, project)),
        ]

        assert {response.status_code for response in responses} == {status.HTTP_403_FORBIDDEN}
        assert PullRequestStateMapping.objects.count() == 5
