# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import transaction

# Module imports
from plane.db.models import PullRequestStateMapping, WorkspaceIntegration


def get_state_mappings(connection: WorkspaceIntegration, project_ids) -> dict:
    """The mapped states of each project that has some: ``{project_id: {event: state_id}}``."""
    mappings = PullRequestStateMapping.objects.filter(
        connection=connection, project_id__in=project_ids, state__deleted_at__isnull=True
    ).order_by("project__name", "created_at")
    states = {}
    for mapping in mappings:
        states.setdefault(mapping.project_id, {})[mapping.event] = mapping.state_id
    return states


@transaction.atomic
def replace_state_mappings(connection: WorkspaceIntegration, project, states: dict):
    """Make ``states`` (an event to a ``State``) the whole mapping of the project."""
    # One at a time, or two saves at once would both insert the same event
    WorkspaceIntegration.objects.select_for_update().get(pk=connection.pk)
    PullRequestStateMapping.objects.filter(connection=connection, project=project).delete()
    for event, state in states.items():
        PullRequestStateMapping.objects.create(connection=connection, project=project, event=event, state=state)
