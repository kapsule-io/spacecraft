/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */
// plane imports
import type { TPullRequestEvent } from "@plane/types";

/** In the order a pull request goes through them. */
export const PULL_REQUEST_EVENTS: { key: TPullRequestEvent; i18n_label: string }[] = [
  { key: "draft", i18n_label: "integrations.state_mappings.events.draft" },
  { key: "opened", i18n_label: "integrations.state_mappings.events.opened" },
  { key: "review_requested", i18n_label: "integrations.state_mappings.events.review_requested" },
  { key: "merged", i18n_label: "integrations.state_mappings.events.merged" },
  { key: "closed", i18n_label: "integrations.state_mappings.events.closed" },
];
