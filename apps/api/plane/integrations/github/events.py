# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Translates what GitHub sends into our events."""

# Django imports
from django.utils.dateparse import parse_datetime

# Module imports
from plane.db.models import PullRequestEvent
from plane.integrations.events import AccountRemoved, IntegrationEvent, PullRequestUpdate

# Authors the repository knows. GitHub reports a member whose membership is private as a
# mere contributor, which is why a branch of the repository itself is enough too.
TRUSTED_AUTHORS = ("OWNER", "MEMBER", "COLLABORATOR")

# The other actions (labels, assignees, locks...) say nothing we use
PULL_REQUEST_ACTIONS = (
    "closed",
    "converted_to_draft",
    "edited",
    "opened",
    "ready_for_review",
    "reopened",
    "review_requested",
    "synchronize",
)


def translate(event: str, payload: dict) -> IntegrationEvent | None:
    """None for an event we have no use for."""
    if event == "installation" and payload["action"] == "deleted":
        return AccountRemoved(account_id=_account_id(payload))
    if event == "pull_request" and payload["action"] in PULL_REQUEST_ACTIONS:
        return _translate_pull_request(payload)
    return None


def _translate_pull_request(payload):
    pull_request = payload["pull_request"]
    if not _is_trusted(pull_request):
        return None
    return PullRequestUpdate(
        account_id=_account_id(payload),
        repository_id=str(pull_request["base"]["repo"]["id"]),
        number=pull_request["number"],
        title=pull_request["title"],
        description=pull_request["body"] or "",
        branch=pull_request["head"]["ref"],
        url=pull_request["html_url"],
        event=_event(payload["action"], pull_request),
        status=_status(pull_request),
        updated_at=parse_datetime(pull_request["updated_at"]),
    )


def _is_trusted(pull_request):
    """Anyone can open a pull request on a public repository, and name any work item in it.

    Only someone who can write to the repository can push a branch to it. From a fork, the
    repository has to know the author.
    """
    head_repository = pull_request["head"]["repo"]  # null once the fork is deleted
    if head_repository and head_repository["id"] == pull_request["base"]["repo"]["id"]:
        return True
    return pull_request["author_association"] in TRUSTED_AUTHORS


def _status(pull_request):
    if pull_request["state"] == "closed":
        return PullRequestEvent.MERGED if pull_request["merged"] else PullRequestEvent.CLOSED
    return PullRequestEvent.DRAFT if pull_request["draft"] else PullRequestEvent.OPENED


def _event(action, pull_request):
    if action in ("edited", "synchronize"):
        return None
    if action == "review_requested":
        # A review can be requested on a closed pull request, which stays closed
        return PullRequestEvent.REVIEW_REQUESTED if pull_request["state"] == "open" else None
    return _status(pull_request)


def _account_id(payload):
    return str(payload["installation"]["id"])
