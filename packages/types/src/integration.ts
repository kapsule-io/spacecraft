/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TIntegrationProvider = "github";

/** The provider's account a workspace is connected to. */
export type TWorkspaceIntegrationConnection = {
  id: string;
  account_name: string;
  account_avatar_url: string;
  manage_url: string;
  created_at: string;
};

export type TWorkspaceIntegration = {
  provider: TIntegrationProvider;
  /** Whether the instance has the credentials the provider needs. */
  is_configured: boolean;
  connection: TWorkspaceIntegrationConnection | null;
};

/** What happens to a pull request that a project can map to a state. */
export type TPullRequestEvent = "draft" | "opened" | "review_requested" | "merged" | "closed";

/** The state ids a project gives its work items by event. An event left out keeps the state as it is. */
export type TPullRequestStates = Partial<Record<TPullRequestEvent, string>>;

export type TProjectStateMapping = {
  project_id: string;
  states: TPullRequestStates;
};

// slack integration
export interface ISlackIntegration {
  id: string;
  created_at: string;
  updated_at: string;
  access_token: string;
  scopes: string;
  bot_user_id: string;
  webhook_url: string;
  data: ISlackIntegrationData;
  team_id: string;
  team_name: string;
  created_by: string;
  updated_by: string;
  project: string;
  workspace: string;
  workspace_integration: string;
}

export interface ISlackIntegrationData {
  ok: boolean;
  team: {
    id: string;
    name: string;
  };
  scope: string;
  app_id: string;
  enterprise: any;
  token_type: string;
  authed_user: string;
  bot_user_id: string;
  access_token: string;
  incoming_webhook: {
    url: string;
    channel: string;
    channel_id: string;
    configuration_url: string;
  };
  is_enterprise_install: boolean;
}
