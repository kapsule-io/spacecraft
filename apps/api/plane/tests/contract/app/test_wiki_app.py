# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""The workspace wiki: pages that belong to the workspace, their collections and their trash."""

import json
import uuid

import pytest
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from plane.bgtasks.deletion_task import soft_delete_related_objects
from plane.bgtasks.page_version_task import track_page_version
from plane.bgtasks.recent_visited_task import recent_visited_task
from plane.db.models import (
    FileAsset,
    Page,
    PageCollection,
    PageVersion,
    Project,
    ProjectMember,
    ProjectPage,
    User,
    UserFavorite,
    Workspace,
    WorkspaceMember,
)


def _user(workspace=None, role=15):
    user = User.objects.create(email=f"w-{uuid.uuid4().hex[:8]}@plane.so", username=uuid.uuid4().hex[:8])
    if workspace:
        WorkspaceMember.objects.create(workspace=workspace, member=user, role=role)
    return user


def _client(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def _page(workspace, owner, **fields):
    fields.setdefault("collection", PageCollection.get_default(workspace))
    return Page.objects.create(workspace=workspace, owned_by=owner, is_global=True, **{"name": "Page", **fields})


def _project_page(workspace, owner):
    project = Project.objects.create(name="P", identifier=uuid.uuid4().hex[:6], workspace=workspace)
    ProjectMember.objects.create(workspace=workspace, project=project, member=owner, role=20)
    page = Page.objects.create(workspace=workspace, owned_by=owner, name="In a project")
    ProjectPage.objects.create(workspace=workspace, project=project, page=page)
    return page


@pytest.fixture
def url(workspace):
    return lambda path="": f"/api/workspaces/{workspace.slug}/pages/{path}"


@pytest.fixture
def collections_url(workspace):
    return lambda path="": f"/api/workspaces/{workspace.slug}/page-collections/{path}"


@pytest.fixture
def member(workspace):
    return _user(workspace)


@pytest.fixture
def guest(workspace):
    return _user(workspace, role=5)


@pytest.mark.contract
@pytest.mark.django_db
class TestWikiPages:
    def test_create_goes_to_the_default_collection(self, session_client, workspace, create_user, url):
        response = session_client.post(url(), {"name": "Welcome", "access": 0}, format="json")

        assert response.status_code == status.HTTP_201_CREATED
        page = Page.objects.get(pk=response.json()["id"])
        assert page.is_global and page.owned_by == create_user
        assert page.collection == PageCollection.get_default(workspace)
        assert not ProjectPage.objects.filter(page=page).exists()
        assert response.json()["collection_id"] == str(page.collection_id)
        assert response.json()["project_ids"] == []

    def test_sub_page_lives_in_its_parents_collection(self, session_client, workspace, create_user, url):
        team = PageCollection.objects.create(workspace=workspace, name="Team", owned_by=create_user)
        parent = _page(workspace, create_user, collection=team)

        response = session_client.post(
            url(),
            {
                "name": "Child",
                "parent_id": str(parent.id),
                "collection_id": str(PageCollection.get_default(workspace).id),
            },
            format="json",
        )

        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["parent_id"] == str(parent.id)
        assert response.json()["collection_id"] == str(team.id)

    def test_parent_must_be_a_visible_wiki_page(self, session_client, workspace, create_user, member, url):
        other = Workspace.objects.create(name="Other", slug="other-ws", owner=member)
        WorkspaceMember.objects.create(workspace=other, member=create_user, role=20)
        parents = [
            _page(workspace, member, access=Page.PRIVATE_ACCESS),
            _page(workspace, member, archived_at=timezone.now().date()),
            _page(other, create_user),
            _project_page(workspace, create_user),
        ]
        for parent in parents:
            response = session_client.post(url(), {"name": "Child", "parent_id": str(parent.id)}, format="json")
            assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_parent_is_fixed_after_creation(self, session_client, workspace, create_user, url):
        parent, page = _page(workspace, create_user), _page(workspace, create_user)

        response = session_client.patch(url(f"{page.id}/"), {"parent_id": str(parent.id)}, format="json")

        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_collection_of_another_workspace_is_refused(self, session_client, create_user, member, url):
        other = Workspace.objects.create(name="Other", slug="other-ws", owner=member)
        foreign = PageCollection.get_default(other)

        response = session_client.post(url(), {"name": "P", "collection_id": str(foreign.id)}, format="json")

        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_list_shows_public_and_own_wiki_pages_only(self, workspace, create_user, member, url):
        public = _page(workspace, create_user)
        mine = _page(workspace, member, access=Page.PRIVATE_ACCESS)
        _page(workspace, create_user, access=Page.PRIVATE_ACCESS)
        _project_page(workspace, member)

        response = _client(member).get(url())

        assert {page["id"] for page in response.json()} == {str(public.id), str(mine.id)}

    def test_guest_reaches_only_own_pages(self, workspace, create_user, guest, url):
        public = _page(workspace, create_user)
        own = _page(workspace, guest)
        client = _client(guest)

        assert [page["id"] for page in client.get(url()).json()] == [str(own.id)]
        assert client.get(url(f"{public.id}/")).status_code == status.HTTP_403_FORBIDDEN
        assert client.post(url(), {"name": "P"}, format="json").status_code == status.HTTP_403_FORBIDDEN

    @pytest.mark.parametrize("path", ["", "description/", "versions/"])
    def test_outsider_and_private_pages_are_denied(self, workspace, create_user, member, url, path):
        public = _page(workspace, create_user)
        private = _page(workspace, create_user, access=Page.PRIVATE_ACCESS)

        assert _client(_user()).get(url(f"{public.id}/{path}")).status_code == status.HTTP_403_FORBIDDEN
        assert _client(member).get(url(f"{public.id}/{path}")).status_code == status.HTTP_200_OK
        assert _client(member).get(url(f"{private.id}/{path}")).status_code == status.HTTP_403_FORBIDDEN

    def test_project_pages_are_not_reachable_through_the_wiki(self, session_client, workspace, create_user, url):
        page = _project_page(workspace, create_user)

        assert session_client.get(url(f"{page.id}/")).status_code == status.HTTP_403_FORBIDDEN

    def test_wiki_pages_are_not_reachable_through_a_project(self, session_client, workspace, create_user):
        project_id = ProjectPage.objects.get(page=_project_page(workspace, create_user)).project_id
        page = _page(workspace, create_user)

        response = session_client.get(f"/api/workspaces/{workspace.slug}/projects/{project_id}/pages/{page.id}/")

        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_member_edits_but_does_not_manage(self, workspace, create_user, member, url):
        page = _page(workspace, create_user)
        client = _client(member)

        assert client.patch(url(f"{page.id}/"), {"name": "New"}, format="json").status_code == status.HTTP_200_OK
        assert client.post(url(f"{page.id}/lock/")).status_code == status.HTTP_400_BAD_REQUEST
        assert client.post(url(f"{page.id}/archive/")).status_code == status.HTTP_400_BAD_REQUEST
        assert client.post(url(f"{page.id}/access/"), {"access": 1}).status_code == status.HTTP_400_BAD_REQUEST
        page.refresh_from_db()
        assert (page.name, page.is_locked, page.archived_at, page.access) == ("New", False, None, 0)

    def test_duplicate_stays_in_the_wiki(self, session_client, workspace, create_user, url):
        page = _page(workspace, create_user)

        response = session_client.post(url(f"{page.id}/duplicate/"))

        assert response.status_code == status.HTTP_201_CREATED
        copy = Page.objects.get(pk=response.json()["id"])
        assert copy.is_global and copy.collection_id == page.collection_id
        assert not ProjectPage.objects.filter(page=copy).exists()

    def test_moving_a_page_takes_its_sub_pages(self, session_client, workspace, create_user, url):
        team = PageCollection.objects.create(workspace=workspace, name="Team", owned_by=create_user)
        page = _page(workspace, create_user)
        child = _page(workspace, create_user, parent=page)
        grandchild = _page(workspace, create_user, parent=child)
        sibling = _page(workspace, create_user)

        response = session_client.patch(url(f"{page.id}/"), {"collection_id": str(team.id)}, format="json")

        assert response.status_code == status.HTTP_200_OK
        assert response.json()["collection_id"] == str(team.id)
        in_team = set(Page.objects.filter(collection=team).values_list("pk", flat=True))
        assert in_team == {page.pk, child.pk, grandchild.pk}
        assert sibling.pk not in in_team


@pytest.mark.contract
@pytest.mark.django_db
class TestPageCollections:
    def test_list_creates_the_default_collection_once(self, session_client, workspace, collections_url):
        first, second = session_client.get(collections_url()).json(), session_client.get(collections_url()).json()

        assert [(c["name"], c["is_default"]) for c in first] == [("General", True)]
        assert [c["id"] for c in first] == [c["id"] for c in second]

    def test_new_collection_goes_last_and_cannot_be_made_default(self, session_client, collections_url):
        session_client.get(collections_url())

        response = session_client.post(collections_url(), {"name": "Team", "is_default": True}, format="json")

        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["is_default"] is False
        assert [c["name"] for c in session_client.get(collections_url()).json()] == ["General", "Team"]

    def test_only_owner_or_admin_changes_a_collection(
        self, session_client, workspace, create_user, member, collections_url
    ):
        theirs = PageCollection.objects.create(workspace=workspace, name="Theirs", owned_by=create_user)
        own = PageCollection.objects.create(workspace=workspace, name="Own", owned_by=member)
        client = _client(member)

        denied = client.patch(collections_url(f"{theirs.id}/"), {"name": "X"}, format="json")
        assert denied.status_code == status.HTTP_403_FORBIDDEN
        assert client.delete(collections_url(f"{theirs.id}/")).status_code == status.HTTP_403_FORBIDDEN
        assert client.patch(collections_url(f"{own.id}/"), {"name": "X"}, format="json").json()["name"] == "X"
        # create_user is an admin of the workspace
        response = session_client.patch(collections_url(f"{own.id}/"), {"name": "Y"}, format="json")
        assert response.json()["name"] == "Y"

    def test_guest_and_outsider_are_denied(self, workspace, guest, collections_url):
        for user in (guest, _user()):
            assert _client(user).get(collections_url()).status_code == status.HTTP_403_FORBIDDEN

    def test_deleting_a_collection_keeps_its_pages(self, session_client, workspace, create_user, collections_url):
        team = PageCollection.objects.create(workspace=workspace, name="Team", owned_by=create_user)
        page = _page(workspace, create_user, collection=team)
        trashed = _page(workspace, create_user, collection=team, deleted_at=timezone.now())

        assert session_client.delete(collections_url(f"{team.id}/")).status_code == status.HTTP_204_NO_CONTENT

        default = PageCollection.get_default(workspace)
        assert Page.objects.get(pk=page.pk).collection == default
        assert Page.all_objects.get(pk=trashed.pk).collection == default

    def test_default_collection_cannot_be_deleted(self, session_client, workspace, collections_url):
        default = PageCollection.get_default(workspace)

        response = session_client.delete(collections_url(f"{default.id}/"))

        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.contract
@pytest.mark.django_db
class TestWikiTrash:
    def _delete(self, client, page, url):
        client.post(url(f"{page.id}/archive/"))
        assert client.delete(url(f"{page.id}/")).status_code == status.HTTP_204_NO_CONTENT
        soft_delete_related_objects("db", "page", page.pk)

    def test_deleted_page_comes_back_with_its_content(self, session_client, workspace, create_user, url):
        page = _page(workspace, create_user)
        fields = {"page": page, "workspace": workspace, "owned_by": create_user}
        version, purged = PageVersion.objects.create(**fields), PageVersion.objects.create(**fields)
        PageVersion.objects.filter(pk=purged.pk).update(deleted_at=timezone.now())
        asset = FileAsset.objects.create(workspace=workspace, page=page, asset="a", entity_type="PAGE_DESCRIPTION")

        self._delete(session_client, page, url)

        assert session_client.get(url()).json() == []
        assert not PageVersion.objects.filter(pk=version.pk).exists()
        trash = session_client.get(url("trash/")).json()
        assert [(p["id"], bool(p["deleted_at"])) for p in trash] == [(str(page.id), True)]

        response = session_client.post(url(f"{page.id}/restore/"))

        assert response.status_code == status.HTTP_200_OK
        assert response.json()["archived_at"] is None
        assert session_client.get(url("trash/")).json() == []
        assert [p["id"] for p in session_client.get(url()).json()] == [str(page.id)]
        assert PageVersion.objects.filter(pk=version.pk).exists()
        assert not PageVersion.objects.filter(pk=purged.pk).exists()
        assert FileAsset.objects.filter(pk=asset.pk).exists()

    def test_sub_pages_survive_their_parent(self, session_client, workspace, create_user, url):
        parent = _page(workspace, create_user)
        child = _page(workspace, create_user, parent=parent)

        self._delete(session_client, parent, url)

        assert Page.objects.get(pk=child.pk).parent_id is None

    def test_trash_follows_the_page_rules(self, workspace, create_user, member, guest, url):
        public = _page(workspace, create_user, deleted_at=timezone.now())
        private = _page(workspace, create_user, access=Page.PRIVATE_ACCESS, deleted_at=timezone.now())
        client = _client(member)

        assert [p["id"] for p in client.get(url("trash/")).json()] == [str(public.id)]
        assert client.post(url(f"{public.id}/restore/")).status_code == status.HTTP_403_FORBIDDEN
        assert client.post(url(f"{private.id}/restore/")).status_code == status.HTTP_404_NOT_FOUND
        assert _client(guest).get(url("trash/")).status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.contract
@pytest.mark.django_db
class TestWikiPagesElsewhere:
    """The features that already know project pages: live editing, favorites, recents, search, files, versions."""

    def test_live_access(self, session_client, workspace, create_user, member, guest, url):
        page = _page(workspace, create_user)
        private = _page(workspace, create_user, access=Page.PRIVATE_ACCESS)
        editable = {"project_id": None, "read_only": False, "frozen": False}

        assert _client(member).get(url(f"{page.id}/live-access/?action=view")).json() == editable
        assert _client(member).get(url(f"{page.id}/live-access/?action=edit")).json() == {"project_id": None}
        assert session_client.get(url(f"{private.id}/live-access/?action=view")).json() == editable
        for user, target in ((member, private), (guest, page), (_user(), page)):
            response = _client(user).get(url(f"{target.id}/live-access/?action=view"))
            assert response.status_code == status.HTTP_404_NOT_FOUND

        Page.objects.filter(pk=page.pk).update(is_locked=True)
        assert session_client.get(url(f"{page.id}/live-access/?action=view")).json() == {**editable, "frozen": True}

    def test_favorites(self, session_client, workspace, create_user, member, url):
        page = _page(workspace, create_user, name="Fav")
        private = _page(workspace, member, access=Page.PRIVATE_ACCESS)
        favorites_url = f"/api/workspaces/{workspace.slug}/user-favorites/"
        payload = {"entity_type": "page", "project_id": None}

        added = session_client.post(favorites_url, {**payload, "entity_identifier": str(page.id)}, format="json")
        denied = session_client.post(favorites_url, {**payload, "entity_identifier": str(private.id)}, format="json")

        assert added.status_code == status.HTTP_200_OK
        assert denied.status_code == status.HTTP_404_NOT_FOUND
        [favorite] = session_client.get(favorites_url).json()
        assert favorite["entity_data"]["name"] == "Fav"
        assert favorite["entity_data"]["project_id"] is None
        assert session_client.get(url()).json()[0]["is_favorite"] is True

        session_client.post(url(f"{page.id}/archive/"))
        assert not UserFavorite.objects.filter(entity_identifier=page.id).exists()

    def test_recent_visits(self, session_client, workspace, create_user):
        page = _page(workspace, create_user, name="Seen")
        recent_visited_task("workspace_page", str(page.id), str(create_user.id), None, workspace.slug)

        response = session_client.get(f"/api/workspaces/{workspace.slug}/recent-visits/?entity_name=workspace_page")

        [visit] = response.json()
        assert visit["entity_data"]["name"] == "Seen"
        assert visit["entity_data"]["project_id"] is None

    def test_search(self, workspace, create_user, member, guest):
        page = _page(workspace, create_user, name="Handbook")
        _page(workspace, create_user, name="Handbook draft", access=Page.PRIVATE_ACCESS)
        search = f"/api/workspaces/{workspace.slug}/search/?search=Handbook&workspace_search=true"

        found = _client(member).get(search).json()["results"]["page"]

        assert [(p["id"], p["project_ids"]) for p in found] == [(str(page.id), [])]
        assert _client(guest).get(search).json()["results"]["page"] == []

    def test_file_rules(self, workspace, create_user, member, guest):
        page = _page(workspace, create_user)
        asset = FileAsset.objects.create(workspace=workspace, page=page, asset="a", entity_type="PAGE_DESCRIPTION")

        assert asset.asset_url == f"/api/assets/v2/workspaces/{workspace.slug}/{asset.id}/"
        assert asset.is_project_accessible_to(member)
        assert not asset.is_project_accessible_to(guest)

    def test_upload_to_a_wiki_page(self, workspace, create_user, member, guest):
        page = _page(workspace, create_user)
        payload = {
            "name": "a.png",
            "type": "image/png",
            "size": 10,
            "entity_type": "PAGE_DESCRIPTION",
            "entity_identifier": str(page.id),
        }
        upload = f"/api/assets/v2/workspaces/{workspace.slug}/"

        assert _client(member).post(upload, payload, format="json").status_code == status.HTTP_200_OK
        assert _client(guest).post(upload, payload, format="json").status_code == status.HTTP_400_BAD_REQUEST

    def test_versions_are_saved(self, session_client, workspace, create_user, url):
        page = _page(workspace, create_user, description_html="<p>New</p>", description_json={"type": "doc"})

        track_page_version(page.id, json.dumps({"description_html": "<p>Old</p>"}), create_user.id)
        # a second change within ten minutes updates the same version
        Page.objects.filter(pk=page.pk).update(description_html="<p>Newer</p>")
        track_page_version(page.id, json.dumps({"description_html": "<p>New</p>"}), create_user.id)

        [listed] = session_client.get(url(f"{page.id}/versions/")).json()
        version = session_client.get(url(f"{page.id}/versions/{listed['id']}/")).json()
        assert version["description_html"] == "<p>Newer</p>"
        assert version["description_json"] == {"type": "doc"}
