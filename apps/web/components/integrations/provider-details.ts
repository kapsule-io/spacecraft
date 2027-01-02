/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import type { TIntegrationProvider } from "@plane/types";
// assets
import githubDarkLogo from "@/app/assets/logos/github-dark.svg?url";
import githubLightLogo from "@/app/assets/logos/github-black.png?url";

type TProviderDetails = {
  name: string;
  i18n_description: string;
  logo: { light: string; dark: string };
};

/** What the settings show of each provider. A new provider needs an entry here. */
export const INTEGRATION_PROVIDER_DETAILS: Record<TIntegrationProvider, TProviderDetails> = {
  github: {
    name: "GitHub",
    i18n_description: "integrations.github.description",
    logo: { light: githubLightLogo, dark: githubDarkLogo },
  },
};

/** Codes the API returns when a connection fails, as translation keys. */
const INTEGRATION_ERRORS: Record<string, string> = {
  access_denied: "integrations.errors.access_denied",
  account_already_connected: "integrations.errors.account_already_connected",
  already_connected: "integrations.errors.already_connected",
  installation_not_found: "integrations.errors.installation_not_found",
  installation_pending_approval: "integrations.errors.installation_pending_approval",
  not_allowed: "integrations.errors.not_allowed",
  not_configured: "integrations.errors.not_configured",
  provider_unavailable: "integrations.errors.provider_unavailable",
};

export const getIntegrationErrorKey = (code: unknown) =>
  (typeof code === "string" && INTEGRATION_ERRORS[code]) || "integrations.errors.unknown";
