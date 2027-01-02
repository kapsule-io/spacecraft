/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TWikiPage } from "@plane/types";
// local imports
import { getPagesPath } from "./page-path";
import { PageService } from "./page.service";

/** What only the pages of the workspace wiki can do. */
export class WikiPageService extends PageService<TWikiPage> {
  async fetchTrash(workspaceSlug: string): Promise<TWikiPage[]> {
    return this.get(`${getPagesPath({ workspaceSlug })}/trash/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async restoreFromTrash(workspaceSlug: string, pageId: string): Promise<TWikiPage> {
    return this.post(`${getPagesPath({ workspaceSlug })}/${pageId}/restore/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
