# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Module imports
from plane.db.models import (
    Issue,
    PullRequestEvent,
    PullRequestLink,
    PullRequestStateMapping,
    StateGroup,
    WorkspaceIntegration,
)
from plane.integrations.events import PullRequestUpdate
from plane.integrations.services.references import find_work_items
from plane.integrations.services.work_items import add_link, change_state, rename_link

OPEN_STATUSES = (PullRequestEvent.DRAFT, PullRequestEvent.OPENED, PullRequestEvent.REVIEW_REQUESTED)

# GitHub dates events to the second, and opening a pull request with reviewers sends two at once
EVENT_ORDER = {event: rank for rank, event in enumerate(PullRequestEvent)}


def apply_pull_request(connection: WorkspaceIntegration, update: PullRequestUpdate):
    """Link the pull request to the work items it names, and move those its title or branch names.

    The caller holds the lock on the connection, so the events of an account apply one by one.
    """
    driven = find_work_items(connection.workspace_id, update.title, update.branch)
    named = driven | find_work_items(connection.workspace_id, update.description)
    links = {
        link.issue_id: link
        for link in PullRequestLink.objects.filter(
            connection=connection, repository_id=update.repository_id, number=update.number
        ).select_related("issue_link")
    }

    # A work item stays linked when the pull request no longer names it
    for issue_id in named | links.keys():
        link = links.get(issue_id) or _create_link(connection, update, issue_id)
        _apply_to_link(connection, update, link, is_driven=issue_id in driven)


def _create_link(connection, update, issue_id):
    issue = Issue.issue_objects.get(pk=issue_id)
    return PullRequestLink.objects.create(
        connection=connection,
        project_id=issue.project_id,
        repository_id=update.repository_id,
        number=update.number,
        issue=issue,
        issue_link=add_link(issue, connection.actor, url=update.url, title=update.title),
        status=update.status,
    )


def _apply_to_link(connection, update, link, is_driven):
    is_outdated = _is_outdated(link, update)
    if not is_outdated:
        link.drives_state = is_driven
        if update.event:
            link.status = update.event
            link.last_event_at = update.updated_at
        link.save(update_fields=["drives_state", "status", "last_event_at", "updated_at"])

    # Someone removed the link by hand: the pull request no longer concerns the work item
    if is_outdated or link.issue_link is None or link.issue_link.deleted_at:
        return
    rename_link(link.issue_link, connection.actor, update.title)
    if is_driven and update.event:
        _move_work_item(connection, update.event, link)


def _is_outdated(link, update):
    """Whether a later event was applied already: nothing guarantees the order they arrive in."""
    if link.last_event_at is None:
        return False
    if update.updated_at == link.last_event_at and update.event:
        return EVENT_ORDER[update.event] < EVENT_ORDER[link.status]
    return update.updated_at < link.last_event_at


def _move_work_item(connection, event, link):
    mapping = (
        PullRequestStateMapping.objects.filter(
            connection=connection, project_id=link.project_id, event=event, state__deleted_at__isnull=True
        )
        .select_related("state")
        .first()
    )
    if mapping is None:
        return
    if event == PullRequestEvent.MERGED and _has_another_open_pull_request(link):
        return

    # Archived since it was linked: not among issue_objects
    issue = Issue.issue_objects.select_for_update(of=("self",)).filter(pk=link.issue_id).first()
    # A pull request does not bring a cancelled work item back
    if issue is None or (issue.state and issue.state.group == StateGroup.CANCELLED):
        return
    change_state(issue, connection.actor, mapping.state)


def _has_another_open_pull_request(link):
    return (
        PullRequestLink.objects.filter(
            issue_id=link.issue_id, drives_state=True, status__in=OPEN_STATUSES, issue_link__deleted_at__isnull=True
        )
        .exclude(issue_link__isnull=True)
        .exclude(pk=link.pk)
        .exists()
    )
