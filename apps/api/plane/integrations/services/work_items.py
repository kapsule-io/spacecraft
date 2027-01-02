# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Changes an integration makes to a work item, with the same trace as a change made by hand."""

# Python imports
import json

# Django imports
from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.utils import timezone

# Module imports
from plane.bgtasks.issue_activities_task import issue_activity
from plane.bgtasks.webhook_task import model_activity
from plane.db.models import Issue, IssueLink, State


def add_link(issue: Issue, actor, url: str, title: str) -> IssueLink:
    """Link the work item to the page, unless it already is."""
    title = _fit_title(title)
    link = IssueLink.objects.filter(issue=issue, url=url).first()
    if link:
        return link

    link = IssueLink(project_id=issue.project_id, issue=issue, url=url, title=title, created_by=actor)
    link.save(disable_auto_set_user=True)
    _record(issue, actor, "link.activity.created", {"id": link.id, "url": url, "title": title}, None)
    return link


def rename_link(link: IssueLink, actor, title: str):
    """Follow the title of the page, unless the link is someone's own or someone renamed it."""
    title = _fit_title(title)
    if link.title == title or link.created_by_id != actor.id or link.updated_by_id not in (None, actor.id):
        return
    link.title = title
    link.updated_by = actor
    link.save(disable_auto_set_user=True, update_fields=["title", "updated_by", "updated_at"])


def change_state(issue: Issue, actor, state: State):
    """Move the work item to the state, unless it is already there."""
    if issue.state_id == state.id:
        return
    previous = {"state_id": str(issue.state_id) if issue.state_id else None}
    requested = {"state_id": str(state.id)}
    issue.state = state
    issue.updated_by = actor
    issue.save(disable_auto_set_user=True, update_fields=["state", "updated_by", "updated_at"])

    _record(issue, actor, "issue.activity.updated", requested, previous)
    # Tells the workspace's own webhooks
    transaction.on_commit(
        lambda: model_activity.delay(
            model_name="issue",
            model_id=str(issue.id),
            requested_data=requested,
            current_instance=json.dumps(previous),
            actor_id=str(actor.id),
            slug=issue.workspace.slug,
            origin=_origin(),
        )
    )


def _record(issue, actor, activity_type, requested, previous):
    """Write the activity and notify the subscribers, once the change is saved for good."""
    transaction.on_commit(
        lambda: issue_activity.delay(
            type=activity_type,
            requested_data=json.dumps(requested, cls=DjangoJSONEncoder),
            current_instance=json.dumps(previous) if previous is not None else None,
            actor_id=str(actor.id),
            issue_id=str(issue.id),
            project_id=str(issue.project_id),
            epoch=int(timezone.now().timestamp()),
            # A bot has no use for the notifications of the work item
            subscriber=False,
            notification=True,
            origin=_origin(),
        )
    )


def _fit_title(title):
    return title[: IssueLink._meta.get_field("title").max_length]


def _origin():
    """Where the links of the notifications lead. There is no request to read it from."""
    return settings.APP_BASE_URL or settings.WEB_URL
