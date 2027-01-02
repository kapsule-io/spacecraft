# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import re
import unicodedata

# Django imports
from django.db.models import Q

# Module imports
from plane.db.models import Issue, Project


def find_work_items(workspace_id, *texts: str) -> set:
    """Ids of the workspace's work items that the texts name, such as ``ALP-12`` or ``alp-12-fix``.

    The search starts from the identifiers of the workspace's projects, because they accept
    nearly any character: no pattern would recognize them all. Archived, draft and triage
    work items are left out.
    """
    projects = {
        _normalize(identifier): project_id
        for project_id, identifier in Project.objects.filter(workspace_id=workspace_id).values_list("id", "identifier")
    }
    if not projects:
        return set()

    # The longest first, so that an identifier never hides another one it is the start of
    identifiers = "|".join(re.escape(item) for item in sorted(projects, key=len, reverse=True))
    # Neither side may touch a letter or a digit. An underscore may: branches use it to separate words
    pattern = re.compile(rf"(?<![^\W_])({identifiers})-([0-9]{{1,9}})(?![^\W_])")
    named = {(projects[match[1]], int(match[2])) for text in texts for match in pattern.finditer(_normalize(text))}
    if not named:
        return set()

    condition = Q()
    for project_id, sequence_id in named:
        condition |= Q(project_id=project_id, sequence_id=sequence_id)
    return set(Issue.issue_objects.filter(condition, workspace_id=workspace_id).values_list("id", flat=True))


def _normalize(text):
    # Identifiers are stored in upper case
    return unicodedata.normalize("NFC", text).upper()
