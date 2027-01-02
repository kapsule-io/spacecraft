/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane types
import { API_BASE_URL } from "@plane/constants";
import type { TPageScope, TPageVersion } from "@plane/types";
// helpers
// services
import { APIService } from "@/services/api.service";
import { getPagesPath } from "./page-path";

export class PageVersionService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async fetchAllVersions(scope: TPageScope, pageId: string): Promise<TPageVersion[]> {
    return this.get(`${getPagesPath(scope)}/${pageId}/versions/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async fetchVersionById(scope: TPageScope, pageId: string, versionId: string): Promise<TPageVersion> {
    return this.get(`${getPagesPath(scope)}/${pageId}/versions/${versionId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async restoreVersion(scope: TPageScope, pageId: string, versionId: string): Promise<void> {
    return this.post(`${getPagesPath(scope)}/${pageId}/versions/${versionId}/restore/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
