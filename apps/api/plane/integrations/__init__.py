# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Connections between a workspace and an outside service (GitHub, and others to come).

``provider.py`` is the contract a service fulfils, ``registry.py`` lists the services and
``services/`` holds what every service shares. Adding one means a new package here and a
line in the registry. The models live in ``plane.db.models.integration``.
"""
