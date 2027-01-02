# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers
import base64

# Module imports
from .base import BaseSerializer
from plane.utils.content_validator import (
    validate_binary_data,
    validate_html_content,
)
from plane.db.models import (
    Page,
    PageCollection,
    PageLabel,
    Label,
    ProjectPage,
    Project,
    PageVersion,
)


class PageSerializer(BaseSerializer):
    is_favorite = serializers.BooleanField(read_only=True)
    labels = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(queryset=Label.objects.all()),
        write_only=True,
        required=False,
    )
    # Many to many
    label_ids = serializers.ListField(child=serializers.UUIDField(), required=False)
    project_ids = serializers.ListField(child=serializers.UUIDField(), required=False)

    class Meta:
        model = Page
        fields = [
            "id",
            "name",
            "owned_by",
            "access",
            "color",
            "labels",
            "is_favorite",
            "is_locked",
            "archived_at",
            "workspace",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
            "view_props",
            "logo_props",
            "label_ids",
            "project_ids",
        ]
        # is_locked and archived_at only change through the lock and archive endpoints
        read_only_fields = [
            "workspace",
            "owned_by",
            "is_locked",
            "archived_at",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
        ]

    def create(self, validated_data):
        labels = validated_data.pop("labels", None)
        owned_by_id = self.context["owned_by_id"]
        description_json = self.context["description_json"]
        description_binary = self.context["description_binary"]
        description_html = self.context["description_html"]

        # The description comes straight from the request, so validate and sanitise it here
        if not isinstance(description_html, str):
            raise serializers.ValidationError({"description_html": "Not a valid string."})
        is_valid, error_message, sanitized_html = validate_html_content(description_html)
        if not is_valid:
            raise serializers.ValidationError({"description_html": error_message})
        if sanitized_html is not None:
            description_html = sanitized_html

        # Create the page
        page = Page.objects.create(
            **validated_data,
            description_json=description_json,
            description_binary=description_binary,
            description_html=description_html,
            owned_by_id=owned_by_id,
            workspace_id=self.get_workspace_id(),
        )

        self.attach(page)

        # Create page labels
        if labels is not None:
            PageLabel.objects.bulk_create(
                [
                    PageLabel(
                        label=label,
                        page=page,
                        workspace_id=page.workspace_id,
                        created_by_id=page.created_by_id,
                        updated_by_id=page.updated_by_id,
                    )
                    for label in labels
                ],
                batch_size=10,
            )
        return page

    def get_workspace_id(self):
        """The workspace a new page belongs to: here, the workspace of its project."""
        return Project.objects.values_list("workspace_id", flat=True).get(pk=self.context["project_id"])

    def attach(self, page):
        """Attach a new page to where it lives: here, the project it was created in."""
        ProjectPage.objects.create(
            workspace_id=page.workspace_id,
            project_id=self.context["project_id"],
            page_id=page.id,
            created_by_id=page.created_by_id,
            updated_by_id=page.updated_by_id,
        )

    def update(self, instance, validated_data):
        labels = validated_data.pop("labels", None)
        if labels is not None:
            PageLabel.objects.filter(page=instance).delete()
            PageLabel.objects.bulk_create(
                [
                    PageLabel(
                        label=label,
                        page=instance,
                        workspace_id=instance.workspace_id,
                        created_by_id=instance.created_by_id,
                        updated_by_id=instance.updated_by_id,
                    )
                    for label in labels
                ],
                batch_size=10,
            )

        return super().update(instance, validated_data)


class PageDetailSerializer(PageSerializer):
    description_html = serializers.CharField()

    class Meta(PageSerializer.Meta):
        fields = PageSerializer.Meta.fields + ["description_html"]

    def validate_description_html(self, value):
        is_valid, error_message, sanitized_html = validate_html_content(value)
        if not is_valid:
            raise serializers.ValidationError(error_message)
        return sanitized_html if sanitized_html is not None else value


class WorkspacePageSerializer(PageSerializer):
    """A wiki page: it lives in a collection of the workspace instead of a project."""

    collection_id = serializers.PrimaryKeyRelatedField(
        source="collection", queryset=PageCollection.objects.all(), required=False
    )
    parent_id = serializers.PrimaryKeyRelatedField(
        source="parent", queryset=Page.objects.filter(is_global=True), required=False, allow_null=True
    )

    class Meta(PageSerializer.Meta):
        fields = PageSerializer.Meta.fields + ["collection_id", "parent_id"]

    def validate_collection_id(self, collection):
        if collection.workspace_id != self.get_workspace_id():
            raise serializers.ValidationError("The collection does not belong to this workspace.")
        return collection

    def validate_parent_id(self, parent):
        # The parent is fixed when the page is created, which is what keeps a page from becoming its own ancestor
        if self.instance is not None:
            raise serializers.ValidationError("The parent page cannot be changed.")
        if parent is None:
            return None
        visible = Page.wiki_pages_visible_to(self.context["owned_by_id"]).filter(
            pk=parent.pk, workspace_id=self.get_workspace_id(), archived_at__isnull=True
        )
        if not visible.exists():
            raise serializers.ValidationError("The parent page does not exist.")
        return parent

    def create(self, validated_data):
        parent = validated_data.get("parent")
        # A page under another one always lives in the same collection
        if parent is not None and parent.collection_id:
            validated_data["collection"] = parent.collection
        elif "collection" not in validated_data:
            validated_data["collection"] = PageCollection.get_default(self.context["workspace"])
        validated_data["is_global"] = True
        return super().create(validated_data)

    def update(self, instance, validated_data):
        collection = validated_data.pop("collection", None)
        instance = super().update(instance, validated_data)
        if collection is not None and collection.pk != instance.collection_id:
            instance.move_to_collection(collection)
        return instance

    def get_workspace_id(self):
        return self.instance.workspace_id if self.instance is not None else self.context["workspace"].id

    def attach(self, page):
        # is_global and the collection are on the page itself
        pass


class WorkspacePageDetailSerializer(WorkspacePageSerializer, PageDetailSerializer):
    class Meta(WorkspacePageSerializer.Meta):
        fields = WorkspacePageSerializer.Meta.fields + ["description_html"]


class PageCollectionSerializer(BaseSerializer):
    class Meta:
        model = PageCollection
        fields = [
            "id",
            "name",
            "logo_props",
            "owned_by",
            "is_default",
            "sort_order",
            "workspace",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["owned_by", "is_default", "workspace", "created_at", "updated_at"]


class PageVersionSerializer(BaseSerializer):
    class Meta:
        model = PageVersion
        fields = [
            "id",
            "workspace",
            "page",
            "last_saved_at",
            "owned_by",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
        ]
        read_only_fields = ["workspace", "page"]


class PageVersionDetailSerializer(BaseSerializer):
    class Meta:
        model = PageVersion
        fields = [
            "id",
            "workspace",
            "page",
            "last_saved_at",
            "description_binary",
            "description_html",
            "description_json",
            "owned_by",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
        ]
        read_only_fields = ["workspace", "page"]


class PageBinaryUpdateSerializer(serializers.Serializer):
    """Serializer for updating page binary description with validation"""

    description_binary = serializers.CharField(required=False, allow_blank=True)
    description_html = serializers.CharField(required=False, allow_blank=True)
    description_json = serializers.JSONField(required=False, allow_null=True)

    def validate_description_binary(self, value):
        """Validate the base64-encoded binary data"""
        if not value:
            return value

        try:
            # Decode the base64 data
            binary_data = base64.b64decode(value)

            # Validate the binary data
            is_valid, error_message = validate_binary_data(binary_data)
            if not is_valid:
                raise serializers.ValidationError(f"Invalid binary data: {error_message}")

            return binary_data
        except Exception as e:
            if isinstance(e, serializers.ValidationError):
                raise
            raise serializers.ValidationError("Failed to decode base64 data")

    def validate_description_html(self, value):
        """Validate the HTML content"""
        if not value:
            return value

        # Use the validation function from utils
        is_valid, error_message, sanitized_html = validate_html_content(value)
        if not is_valid:
            raise serializers.ValidationError(error_message)

        # Return sanitized HTML if available, otherwise return original
        return sanitized_html if sanitized_html is not None else value

    def update(self, instance, validated_data):
        """Update the page instance with validated data"""
        if "description_binary" in validated_data:
            instance.description_binary = validated_data.get("description_binary")

        if "description_html" in validated_data:
            instance.description_html = validated_data.get("description_html")

        if "description_json" in validated_data:
            instance.description_json = validated_data.get("description_json")

        instance.save()
        return instance
