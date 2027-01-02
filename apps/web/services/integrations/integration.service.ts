/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type {
  IExportServiceResponse,
  TIntegrationProvider,
  TProjectStateMapping,
  TWorkspaceIntegration,
} from "@plane/types";
import { APIService } from "@/services/api.service";
// types
// helper

export class IntegrationService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async list(workspaceSlug: string): Promise<TWorkspaceIntegration[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/integrations/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** Starts a connection. The browser has to continue on the returned page of the provider. */
  async connect(workspaceSlug: string, provider: TIntegrationProvider): Promise<{ redirect_url: string }> {
    return this.post(`/api/workspaces/${workspaceSlug}/integrations/${provider}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async disconnect(workspaceSlug: string, provider: TIntegrationProvider): Promise<void> {
    return this.delete(`/api/workspaces/${workspaceSlug}/integrations/${provider}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async listStateMappings(workspaceSlug: string, provider: TIntegrationProvider): Promise<TProjectStateMapping[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/integrations/${provider}/state-mappings/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** Replaces the whole mapping of the project. */
  async saveStateMapping(
    workspaceSlug: string,
    provider: TIntegrationProvider,
    { project_id, states }: TProjectStateMapping
  ): Promise<void> {
    return this.put(`/api/workspaces/${workspaceSlug}/integrations/${provider}/state-mappings/${project_id}/`, {
      states,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteStateMapping(workspaceSlug: string, provider: TIntegrationProvider, projectId: string): Promise<void> {
    return this.delete(`/api/workspaces/${workspaceSlug}/integrations/${provider}/state-mappings/${projectId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getExportsServicesList(
    workspaceSlug: string,
    cursor: string,
    per_page: number
  ): Promise<IExportServiceResponse> {
    return this.get(`/api/workspaces/${workspaceSlug}/export-issues`, {
      params: {
        per_page,
        cursor,
      },
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
