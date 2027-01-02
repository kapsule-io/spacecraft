# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import models

# Module imports
from plane.db.models.base import BaseModel
from plane.db.models.project import ProjectBaseModel


class PullRequestEvent(models.TextChoices):
    """What happens to a pull request that a project can map to a state."""

    DRAFT = "draft", "Draft"
    OPENED = "opened", "Opened"
    REVIEW_REQUESTED = "review_requested", "Review requested"
    MERGED = "merged", "Merged"
    CLOSED = "closed", "Closed without merging"


class PullRequestStateMapping(ProjectBaseModel):
    """The state a work item of the project takes on an event. No row: the state is left alone."""

    connection = models.ForeignKey(
        "db.WorkspaceIntegration", on_delete=models.CASCADE, related_name="pull_request_state_mappings"
    )
    event = models.CharField(max_length=30, choices=PullRequestEvent.choices)
    state = models.ForeignKey("db.State", on_delete=models.CASCADE, related_name="pull_request_state_mappings")

    def __str__(self):
        return f"{self.event} -> {self.state_id}"

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["connection", "project", "event"],
                condition=models.Q(deleted_at__isnull=True),
                name="pull_request_state_mapping_unique_when_deleted_at_null",
            )
        ]
        verbose_name = "Pull Request State Mapping"
        verbose_name_plural = "Pull Request State Mappings"
        db_table = "pull_request_state_mappings"
        ordering = ("-created_at",)


class PullRequestLink(ProjectBaseModel):
    """A pull request that names a work item."""

    connection = models.ForeignKey(
        "db.WorkspaceIntegration", on_delete=models.CASCADE, related_name="pull_request_links"
    )
    # The provider's id: unlike a name, it survives a rename or a transfer
    repository_id = models.CharField(max_length=255)
    number = models.PositiveIntegerField()
    issue = models.ForeignKey("db.Issue", on_delete=models.CASCADE, related_name="pull_request_links")
    # Empty once someone removed the link by hand: the pull request then leaves the work item alone
    issue_link = models.ForeignKey(
        "db.IssueLink", on_delete=models.SET_NULL, null=True, blank=True, related_name="pull_request_links"
    )
    # False when only the description names the work item: it is linked, its state is left alone
    drives_state = models.BooleanField(default=False)
    status = models.CharField(max_length=30, choices=PullRequestEvent.choices)
    # The provider's date of the last event applied to ``status``. Older events are ignored
    last_event_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.repository_id}#{self.number} <{self.issue_id}>"

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["connection", "repository_id", "number", "issue"],
                condition=models.Q(deleted_at__isnull=True),
                name="pull_request_link_unique_when_deleted_at_null",
            )
        ]
        verbose_name = "Pull Request Link"
        verbose_name_plural = "Pull Request Links"
        db_table = "pull_request_links"
        ordering = ("-created_at",)


class IntegrationDelivery(BaseModel):
    """An event a provider sent. Its content is not kept."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSED = "processed", "Processed"
        IGNORED = "ignored", "Ignored"
        FAILED = "failed", "Failed"

    provider = models.CharField(max_length=255)
    # The provider's id of the event, the same when it sends it again
    delivery_id = models.CharField(max_length=255)
    event = models.CharField(max_length=255)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    error = models.TextField(blank=True)

    @property
    def is_done(self):
        return self.status in (self.Status.PROCESSED, self.Status.IGNORED)

    def __str__(self):
        return f"{self.provider} {self.event} {self.delivery_id}"

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["provider", "delivery_id"], name="integration_delivery_unique_delivery_id")
        ]
        verbose_name = "Integration Delivery"
        verbose_name_plural = "Integration Deliveries"
        db_table = "integration_deliveries"
        ordering = ("-created_at",)
