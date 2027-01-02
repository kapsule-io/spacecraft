/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useTheme } from "next-themes";
// plane imports
import type { TIntegrationProvider } from "@plane/types";
import { resolveGeneralTheme } from "@plane/utils";
// local imports
import { INTEGRATION_PROVIDER_DETAILS } from "./provider-details";

/** Decorative: the provider's name is always next to it. */
export function ProviderLogo({ provider }: { provider: TIntegrationProvider }) {
  const { resolvedTheme } = useTheme();
  const { logo } = INTEGRATION_PROVIDER_DETAILS[provider];

  return (
    <div className="grid size-11 shrink-0 place-items-center rounded-lg border border-subtle bg-layer-1">
      <img src={resolveGeneralTheme(resolvedTheme) === "dark" ? logo.dark : logo.light} alt="" className="size-6" />
    </div>
  );
}
