/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import useSWR from "swr";
// plane imports
import { WORKSPACE_INTEGRATIONS } from "@plane/constants";
// services
import { IntegrationService } from "@/services/integrations";

const integrationService = new IntegrationService();

/** The integrations of the instance, with the account the workspace is connected to, if any. */
export const useIntegrations = (workspaceSlug: string) => {
  const { data, error, mutate } = useSWR(WORKSPACE_INTEGRATIONS(workspaceSlug), () =>
    integrationService.list(workspaceSlug)
  );

  return { integrations: data, hasError: !data && !!error, refreshIntegrations: mutate };
};
