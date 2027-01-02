/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */
import { useState } from "react";
// plane imports
import { Banner } from "@makeplane/propel/components/banner";
import { Button } from "@makeplane/propel/components/button";
import { EmptyStateCompact } from "@plane/blocks/empty-state";
import { useTranslation } from "@plane/i18n";
import type { TIntegrationProvider, TProjectStateMapping } from "@plane/types";
// components
import { SettingsHeading } from "@/components/settings/heading";
// hooks
import { useIntegrationStateMappings } from "@/hooks/use-integration-state-mappings";
// local imports
import { StateMappingsList } from "./list";
import { StateMappingModal } from "./modal";

type Props = {
  provider: TIntegrationProvider;
  workspaceSlug: string;
};

/** Which state a work item takes when its pull request changes, project by project. */
export function IntegrationStateMappings(props: Props) {
  const { provider, workspaceSlug } = props;
  // states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editedMapping, setEditedMapping] = useState<TProjectStateMapping | null>(null);
  // plane hooks
  const { t } = useTranslation();
  // hooks
  const { stateMappings, hasError, saveStateMapping, deleteStateMapping } = useIntegrationStateMappings(
    workspaceSlug,
    provider
  );

  const openModal = (mapping: TProjectStateMapping | null) => {
    setEditedMapping(mapping);
    setIsModalOpen(true);
  };

  return (
    <section className="flex flex-col gap-4">
      <StateMappingModal
        isOpen={isModalOpen}
        mapping={editedMapping}
        mappedProjectIds={(stateMappings ?? []).map((mapping) => mapping.project_id)}
        onClose={() => setIsModalOpen(false)}
        onSave={saveStateMapping}
      />
      <SettingsHeading
        variant="h6"
        title={t("integrations.state_mappings.title")}
        description={t("integrations.state_mappings.description", { example: "ALP-12" })}
        control={
          <Button
            variant="secondary"
            size="md"
            stretch="auto"
            label={t("integrations.state_mappings.add")}
            disabled={!stateMappings}
            onClick={() => openModal(null)}
          />
        }
      />
      {hasError && <Banner placement="inline" variant="danger" title={t("integrations.load_error")} />}
      {stateMappings?.length === 0 && (
        <EmptyStateCompact
          assetKey="settings"
          title={t("integrations.state_mappings.empty_title")}
          description={t("integrations.state_mappings.empty_description")}
          align="start"
          rootClassName="py-8"
        />
      )}
      {!!stateMappings?.length && (
        <StateMappingsList
          mappings={stateMappings}
          onDelete={deleteStateMapping}
          onEdit={openModal}
          workspaceSlug={workspaceSlug}
        />
      )}
    </section>
  );
}
