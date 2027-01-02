# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""What a provider can tell us, in our own words. The services know these, never a provider's payload."""

# Python imports
from dataclasses import dataclass
from datetime import datetime

# Module imports
from plane.db.models import PullRequestEvent


@dataclass(frozen=True)
class PullRequestUpdate:
    """Something happened to a pull request."""

    # The connected account it comes from, see ``ConnectedAccount.external_id``
    account_id: str
    repository_id: str
    number: int
    title: str
    description: str
    branch: str
    url: str
    # None for a change that never moves a work item, such as an edited title
    event: PullRequestEvent | None
    # Where the pull request stands now
    status: PullRequestEvent
    updated_at: datetime


@dataclass(frozen=True)
class AccountRemoved:
    """The account's owner ended the connection on the provider's side."""

    account_id: str


IntegrationEvent = PullRequestUpdate | AccountRemoved
