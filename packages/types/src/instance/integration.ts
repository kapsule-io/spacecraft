/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TInstanceGithubAppConfigurationKeys =
  | "GITHUB_APP_NAME"
  | "GITHUB_APP_CLIENT_ID"
  | "GITHUB_APP_CLIENT_SECRET"
  | "GITHUB_APP_WEBHOOK_SECRET";

export type TInstanceIntegrationConfigurationKeys = TInstanceGithubAppConfigurationKeys;
