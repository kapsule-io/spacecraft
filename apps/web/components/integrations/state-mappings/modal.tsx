/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */
import type { FormEvent } from "react";
import { useState } from "react";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TProjectStateMapping, TPullRequestEvent, TPullRequestStates } from "@plane/types";
// components
import { ProjectSelect } from "@/components/dropdowns/project/project-select";
import { StateSelect } from "@/components/dropdowns/state/state-select";
// local imports
import { PULL_REQUEST_EVENTS } from "./events";

type FormProps = {
  /** The mapping to edit, or null to add a project. */
  mapping: TProjectStateMapping | null;
  /** Projects that are in the list already, so not offered again. */
  mappedProjectIds: string[];
  onClose: () => void;
  onSave: (mapping: TProjectStateMapping) => Promise<void>;
};

type Props = FormProps & {
  isOpen: boolean;
};

export function StateMappingModal(props: Props) {
  const { isOpen, ...formProps } = props;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) formProps.onClose();
      }}
    >
      {/* Unmounted once closed, so the form starts from its mapping each time */}
      <DialogContent size="md">
        <StateMappingForm {...formProps} />
      </DialogContent>
    </Dialog>
  );
}

function StateMappingForm(props: FormProps) {
  const { mapping, mappedProjectIds, onClose, onSave } = props;
  // states
  const [projectId, setProjectId] = useState<string | null>(mapping?.project_id ?? null);
  const [states, setStates] = useState<TPullRequestStates>(mapping?.states ?? {});
  const [isSaving, setIsSaving] = useState(false);
  // plane hooks
  const { t } = useTranslation();

  const handleProjectChange = (nextProjectId: string | null) => {
    setProjectId(nextProjectId);
    // States belong to a project
    setStates({});
  };

  const handleStateChange = (event: TPullRequestEvent, stateId: string | undefined) =>
    setStates((current) => {
      const { [event]: _previous, ...others } = current;
      return stateId ? { ...others, [event]: stateId } : others;
    });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!projectId) return;
    setIsSaving(true);
    try {
      await onSave({ project_id: projectId, states });
      onClose();
    } catch {
      setToast({ type: "error", title: t("error"), message: t("integrations.state_mappings.save_error") });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex min-h-0 flex-1 flex-col">
      <DialogMain>
        <DialogHeader>
          <DialogHeading>
            <DialogTitle>{t("integrations.state_mappings.title")}</DialogTitle>
          </DialogHeading>
        </DialogHeader>
        <DialogBody tabIndex={0}>
          <div className="flex flex-col gap-4">
            <ProjectSelect
              value={projectId}
              onChange={handleProjectChange}
              variant="select-md"
              placeholder={t("integrations.state_mappings.select_project")}
              disabled={!!mapping}
              filterOption={(id) => !mappedProjectIds.includes(id)}
            />
            {projectId &&
              PULL_REQUEST_EVENTS.map(({ key, i18n_label }) => (
                <div key={key} className="flex min-h-8 items-center justify-between gap-4">
                  <span className="text-body-xs-regular text-secondary">{t(i18n_label)}</span>
                  <div className="flex items-center gap-1">
                    {states[key] && (
                      <Button
                        variant="ghost"
                        size="sm"
                        stretch="auto"
                        label={t("common.clear")}
                        onClick={() => handleStateChange(key, undefined)}
                      />
                    )}
                    <StateSelect
                      projectId={projectId}
                      value={states[key]}
                      onChange={(stateId) => handleStateChange(key, stateId)}
                      variant="pill-md"
                      placeholder={t("integrations.state_mappings.no_change")}
                    />
                  </div>
                </div>
              ))}
          </div>
        </DialogBody>
      </DialogMain>
      <DialogActions>
        <Button variant="secondary" size="md" stretch="auto" onClick={onClose} label={t("cancel")} />
        <Button
          variant="primary"
          size="md"
          stretch="auto"
          type="submit"
          loading={isSaving}
          disabled={!projectId || Object.keys(states).length === 0}
          label={t("save")}
        />
      </DialogActions>
    </form>
  );
}
