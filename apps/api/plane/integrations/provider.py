# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
from abc import ABC, abstractmethod
from dataclasses import dataclass, field


@dataclass(frozen=True)
class ConnectedAccount:
    """The account on the provider's side, once the user has proved access to it."""

    external_id: str
    name: str
    avatar_url: str = ""
    # Where the account's owner manages the connection on the provider's side
    manage_url: str = ""


@dataclass(frozen=True)
class Redirection:
    """The next page of the provider to visit, and what to remember until the user is back."""

    url: str
    pending: dict = field(default_factory=dict)


class IntegrationProvider(ABC):
    """What an outside service implements so that a workspace can connect to it.

    A connection is a chain of redirections to the provider. Each one comes back to the same
    callback URL, where ``resume_connection`` either asks for another redirection or returns
    the account. The caller owns ``state``: it creates one per redirection, and checks it
    before it resumes.
    """

    key: str
    title: str

    @abstractmethod
    def is_configured(self) -> bool:
        """Whether the instance has the credentials this provider needs."""

    @abstractmethod
    def begin_connection(self, state: str, redirect_uri: str) -> Redirection:
        """First page of the provider to send the user to."""

    @abstractmethod
    def resume_connection(
        self, params: dict, pending: dict, state: str, redirect_uri: str
    ) -> Redirection | ConnectedAccount:
        """Handle a return from the provider. Raises ``IntegrationError`` when it cannot go on.

        ``params`` comes from the browser, so nothing in it is proven. ``pending`` is what the
        last ``Redirection`` asked to remember.
        """
