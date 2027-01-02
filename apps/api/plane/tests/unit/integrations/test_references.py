# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import unicodedata

import pytest

from plane.db.models import Issue, Project, State
from plane.integrations.services.references import find_work_items
from plane.tests.factories import WorkspaceFactory


def _make_issue(workspace, identifier):
    project = Project.objects.create(name=identifier, identifier=identifier, workspace=workspace)
    State.objects.create(name="Todo", group="unstarted", color="#000000", project=project, default=True)
    return Issue.objects.create(name=identifier, project=project)


@pytest.mark.unit
@pytest.mark.django_db
class TestFindWorkItems:
    @pytest.mark.parametrize(
        "text",
        [
            "ALP-1",
            "alp-1",
            "[ALP-1] Fix",
            "ALP-1: fix",
            "feature/alp-1-fix",
            "feature/alp-1_fix",
            "fix_alp-1",
            "Closes ALP-1.",
            "ALP-99 and ALP-1",
        ],
    )
    def test_finds_the_identifier(self, text):
        workspace = WorkspaceFactory()
        issue = _make_issue(workspace, "ALP")
        assert find_work_items(workspace.id, text) == {issue.id}

    @pytest.mark.parametrize(
        "text", ["", "ALP", "ALP 1", "ALP-", "ALP-12", "ALP-1a", "XALP-1", "BET-1", "ALP-99999999999999999999"]
    )
    def test_ignores_what_only_looks_like_it(self, text):
        workspace = WorkspaceFactory()
        _make_issue(workspace, "ALP")
        assert find_work_items(workspace.id, text) == set()

    @pytest.mark.parametrize("identifier", ["ÉTÉ", "ПРО", "設計", "A_B", "MY APP", "STRASSE", "A/B", "A[B"])
    def test_accepts_any_identifier_a_project_can_have(self, identifier):
        workspace = WorkspaceFactory()
        issue = _make_issue(workspace, identifier)
        assert find_work_items(workspace.id, f"{identifier.lower()}-1") == {issue.id}
        # As a file system that splits accents would write it
        assert find_work_items(workspace.id, unicodedata.normalize("NFD", f"{identifier}-1")) == {issue.id}

    def test_tells_identifiers_that_contain_one_another_apart(self):
        workspace = WorkspaceFactory()
        issues = {identifier: _make_issue(workspace, identifier) for identifier in ("B", "A_B", "AB")}
        for identifier, issue in issues.items():
            assert find_work_items(workspace.id, f"{identifier}-1") == {issue.id}

    def test_reads_every_text(self):
        workspace = WorkspaceFactory()
        first, second = _make_issue(workspace, "ALP"), _make_issue(workspace, "BET")
        assert find_work_items(workspace.id, "ALP-1", "bet-1") == {first.id, second.id}

    def test_a_workspace_without_project(self):
        assert find_work_items(WorkspaceFactory().id, "ALP-1") == set()
