# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from plane.db.models import PullRequestEvent, State, WorkspaceIntegration


class WorkspaceIntegrationSerializer(serializers.ModelSerializer):
    account_name = serializers.CharField(source="metadata.account_name", default="", read_only=True)
    account_avatar_url = serializers.CharField(source="metadata.account_avatar_url", default="", read_only=True)
    manage_url = serializers.CharField(source="metadata.manage_url", default="", read_only=True)

    class Meta:
        model = WorkspaceIntegration
        fields = ["id", "account_name", "account_avatar_url", "manage_url", "created_at"]
        read_only_fields = fields


class ProjectStateMappingSerializer(serializers.Serializer):
    """The states of one project by pull request event. An event left out keeps the state as it is."""

    states = serializers.DictField(child=serializers.UUIDField())

    def validate_states(self, value):
        """Turn the ids into states, which have to be the project's own."""
        unknown_events = value.keys() - set(PullRequestEvent.values)
        if unknown_events:
            raise serializers.ValidationError(f"Unknown events: {', '.join(sorted(unknown_events))}")
        states = State.objects.filter(project_id=self.context["project_id"]).in_bulk(value.values())
        if any(state_id not in states for state_id in value.values()):
            raise serializers.ValidationError("A state does not belong to the project")
        return {event: states[state_id] for event, state_id in value.items()}
