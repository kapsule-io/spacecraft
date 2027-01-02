/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// types
import { API_BASE_URL } from "@plane/constants";
import type { TDocumentPayload, TPage, TPageScope } from "@plane/types";
// helpers
// services
import { APIService } from "@/services/api.service";
import { FileUploadService } from "@/services/file-upload.service";
import { getPagesPath } from "./page-path";

/** What can be done with a page wherever it lives. */
export class PageService<T extends TPage = TPage> extends APIService {
  private fileUploadService: FileUploadService;

  constructor() {
    super(API_BASE_URL);
    // upload service
    this.fileUploadService = new FileUploadService();
  }

  async fetchAll(scope: TPageScope): Promise<T[]> {
    return this.get(`${getPagesPath(scope)}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async fetchById(scope: TPageScope, pageId: string, trackVisit: boolean): Promise<T> {
    return this.get(`${getPagesPath(scope)}/${pageId}/`, {
      params: {
        track_visit: trackVisit,
      },
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async create(scope: TPageScope, data: Partial<T>): Promise<T> {
    return this.post(`${getPagesPath(scope)}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async update(scope: TPageScope, pageId: string, data: Partial<T>): Promise<T> {
    return this.patch(`${getPagesPath(scope)}/${pageId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateAccess(scope: TPageScope, pageId: string, data: Pick<TPage, "access">): Promise<void> {
    return this.post(`${getPagesPath(scope)}/${pageId}/access/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async remove(scope: TPageScope, pageId: string): Promise<void> {
    return this.delete(`${getPagesPath(scope)}/${pageId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async archive(
    scope: TPageScope,
    pageId: string
  ): Promise<{
    archived_at: string;
  }> {
    return this.post(`${getPagesPath(scope)}/${pageId}/archive/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async restore(scope: TPageScope, pageId: string): Promise<void> {
    return this.delete(`${getPagesPath(scope)}/${pageId}/archive/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async lock(scope: TPageScope, pageId: string): Promise<void> {
    return this.post(`${getPagesPath(scope)}/${pageId}/lock/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async unlock(scope: TPageScope, pageId: string): Promise<void> {
    return this.delete(`${getPagesPath(scope)}/${pageId}/lock/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async fetchDescriptionBinary(scope: TPageScope, pageId: string): Promise<any> {
    return this.get(`${getPagesPath(scope)}/${pageId}/description/`, {
      headers: {
        "Content-Type": "application/octet-stream",
      },
      responseType: "arraybuffer",
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateDescription(scope: TPageScope, pageId: string, data: TDocumentPayload): Promise<any> {
    return this.patch(`${getPagesPath(scope)}/${pageId}/description/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error;
      });
  }

  async duplicate(scope: TPageScope, pageId: string): Promise<T> {
    return this.post(`${getPagesPath(scope)}/${pageId}/duplicate/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
