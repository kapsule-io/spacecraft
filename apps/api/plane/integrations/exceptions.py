# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.


class IntegrationError(Exception):
    """A connection that cannot go on. ``code`` is what the web app translates."""

    def __init__(self, code):
        self.code = code
        super().__init__(code)
