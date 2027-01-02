/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */
import useSWR from "swr";
// plane imports
import { INTEGRATION_STATE_MAPPINGS } from "@plane/constants";
import type { TIntegrationProvider, TProjectStateMapping } from "@plane/types";
// services
import { IntegrationService } from "@/services/integrations";

const integrationService = new IntegrationService();

/** The states that pull requests give to work items, for each project that has some. */
export const useIntegrationStateMappings = (workspaceSlug: string, provider: TIntegrationProvider) => {
  const { data, error, mutate } = useSWR(INTEGRATION_STATE_MAPPINGS(workspaceSlug, provider), () =>
    integrationService.listStateMappings(workspaceSlug, provider)
  );

  const saveStateMapping = async (mapping: TProjectStateMapping) => {
    await integrationService.saveStateMapping(workspaceSlug, provider, mapping);
    await mutate();
  };

  const deleteStateMapping = async (projectId: string) => {
    await integrationService.deleteStateMapping(workspaceSlug, provider, projectId);
    await mutate();
  };

  return { stateMappings: data, hasError: !data && !!error, saveStateMapping, deleteStateMapping };
};
