# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Sends a pull request event to a local API, signed as GitHub would, to try the integration without GitHub."""

# Python imports
import hashlib
import hmac
import json
import uuid

# Third party imports
import requests

# Django imports
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

# Module imports
from plane.db.models import WorkspaceIntegration
from plane.integrations.github.events import PULL_REQUEST_ACTIONS
from plane.license.utils.instance_value import get_configuration_value

REPOSITORY = "example/repository"
REPOSITORY_ID = 1


def build_payload(action, installation_id, number=1, title="", branch="main-fix", **pull_request):
    """The part of GitHub's ``pull_request`` payload that we read."""
    repository = {"id": REPOSITORY_ID, "full_name": REPOSITORY}
    return {
        "action": action,
        "installation": {"id": installation_id},
        "pull_request": {
            "number": number,
            "title": title,
            "body": None,
            "html_url": f"https://github.com/{REPOSITORY}/pull/{number}",
            "state": "closed" if action == "closed" else "open",
            "draft": False,
            "merged": False,
            "updated_at": timezone.now().strftime("%Y-%m-%dT%H:%M:%SZ"),
            "author_association": "MEMBER",
            "head": {"ref": branch, "repo": repository},
            "base": {"ref": "main", "repo": repository},
            **pull_request,
        },
    }


def sign(body: bytes, secret: str) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


class Command(BaseCommand):
    help = "Send a signed GitHub pull request event to the local API"

    def add_arguments(self, parser):
        parser.add_argument("workspace", help="Slug of a workspace connected to GitHub")
        parser.add_argument("action", choices=PULL_REQUEST_ACTIONS)
        parser.add_argument("--title", default="", help='Title of the pull request, e.g. "ALP-12: fix the login"')
        parser.add_argument("--branch", default="main-fix")
        parser.add_argument("--body", default=None, help="Description of the pull request")
        parser.add_argument("--number", type=int, default=1)
        parser.add_argument("--draft", action="store_true")
        parser.add_argument("--merged", action="store_true", help="With the closed action")
        parser.add_argument("--delivery", default=None, help="Id of a former delivery, to send it again")
        parser.add_argument("--api-url", default="http://localhost:8000")

    def handle(self, *args, **options):
        connection = WorkspaceIntegration.objects.filter(
            workspace__slug=options["workspace"], integration__provider="github"
        ).first()
        if connection is None:
            raise CommandError("This workspace is not connected to GitHub")
        (secret,) = get_configuration_value([{"key": "GITHUB_APP_WEBHOOK_SECRET", "default": ""}])
        if not secret:
            raise CommandError("The webhook secret of the GitHub App is not configured")

        payload = build_payload(
            options["action"],
            connection.external_id,
            number=options["number"],
            title=options["title"],
            branch=options["branch"],
            body=options["body"],
            draft=options["draft"],
            merged=options["merged"],
        )
        body = json.dumps(payload).encode()
        delivery_id = options["delivery"] or str(uuid.uuid4())
        response = requests.post(
            f"{options['api_url'].rstrip('/')}/api/integrations/github/webhook/",
            data=body,
            headers={
                "Content-Type": "application/json",
                "X-GitHub-Event": "pull_request",
                "X-GitHub-Delivery": delivery_id,
                "X-Hub-Signature-256": sign(body, secret),
            },
            timeout=10,
        )
        if response.status_code != 202:
            raise CommandError(f"The API refused the event: {response.status_code} {response.text}")
        self.stdout.write(self.style.SUCCESS(f"Sent. Delivery: {delivery_id}"))
