/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */
import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@makeplane/propel/components/menu";
import { DeleteOutline, EditOutline, MoreHorizontalOutline } from "@makeplane/propel/icons";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TProjectStateMapping } from "@plane/types";
// components
import type { DataTableColumn } from "@/components/common/data-table";
import { DataTable } from "@/components/common/data-table";
import { ReadonlyState } from "@/components/readonly/state";
// hooks
import { useProject } from "@/hooks/store/use-project";
// local imports
import { PULL_REQUEST_EVENTS } from "./events";

type Props = {
  mappings: TProjectStateMapping[];
  onDelete: (projectId: string) => Promise<void>;
  onEdit: (mapping: TProjectStateMapping) => void;
  workspaceSlug: string;
};

export const StateMappingsList = observer(function StateMappingsList(props: Props) {
  const { mappings, onDelete, onEdit, workspaceSlug } = props;
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { getProjectById } = useProject();

  const columns: DataTableColumn<TProjectStateMapping>[] = [
    {
      key: "project",
      content: t("common.project"),
      tdRender: ({ project_id }) => (
        <span className="block max-w-40 truncate text-body-xs-medium text-primary">
          {getProjectById(project_id)?.name}
        </span>
      ),
    },
    ...PULL_REQUEST_EVENTS.map(({ key, i18n_label }) => ({
      key,
      content: t(i18n_label),
      tdRender: ({ project_id, states }: TProjectStateMapping) =>
        states[key] ? (
          <ReadonlyState
            className="max-w-36"
            value={states[key]}
            projectId={project_id}
            workspaceSlug={workspaceSlug}
          />
        ) : (
          <span className="text-body-xs-regular text-placeholder">{t("integrations.state_mappings.no_change")}</span>
        ),
    })),
    {
      key: "actions",
      content: "",
      padding: "trigger",
      tdRender: (mapping) => (
        <div className="flex justify-end px-2">
          <StateMappingQuickActions
            projectName={getProjectById(mapping.project_id)?.name ?? ""}
            onDelete={() => onDelete(mapping.project_id)}
            onEdit={() => onEdit(mapping)}
          />
        </div>
      ),
    },
  ];

  return (
    <DataTable<TProjectStateMapping> columns={columns} data={mappings} keyExtractor={(mapping) => mapping.project_id} />
  );
});

type QuickActionsProps = {
  onDelete: () => Promise<void>;
  onEdit: () => void;
  projectName: string;
};

function StateMappingQuickActions(props: QuickActionsProps) {
  const { onDelete, onEdit, projectName } = props;
  // states
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  // plane hooks
  const { t } = useTranslation();

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete();
      setIsDeleteModalOpen(false);
    } catch {
      setToast({ type: "error", title: t("error"), message: t("integrations.state_mappings.save_error") });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <ConfirmDialog
        isOpen={isDeleteModalOpen}
        handleClose={() => setIsDeleteModalOpen(false)}
        handleSubmit={handleDelete}
        isSubmitting={isDeleting}
        title={t("integrations.state_mappings.delete_title", { project: projectName })}
        content={t("integrations.state_mappings.delete_description")}
      />
      <Menu>
        <MenuTrigger
          render={
            <IconButton
              variant="ghost"
              size="sm"
              aria-label={t("aria_labels.common.more_actions")}
              icon={<Icon icon={MoreHorizontalOutline} />}
            />
          }
        />
        <MenuContent side="bottom" align="end">
          <MenuItem icon={<Icon icon={EditOutline} />} label={t("common.actions.edit")} onClick={onEdit} />
          <MenuSeparator />
          <MenuItem
            variant="danger"
            icon={<Icon icon={DeleteOutline} />}
            label={t("common.actions.delete")}
            onClick={() => setIsDeleteModalOpen(true)}
          />
        </MenuContent>
      </Menu>
    </>
  );
}
