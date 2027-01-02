/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { AppError } from "@/lib/errors";
import { PageService } from "./extended.service";

interface WorkspacePageServiceParams {
  workspaceSlug: string | null;
  cookie: string | null;
}

/** The pages of the workspace wiki, which belong to no project. */
export class WorkspacePageService extends PageService {
  protected basePath: string;

  constructor(params: WorkspacePageServiceParams) {
    super();
    const { workspaceSlug, cookie } = params;
    if (!workspaceSlug) throw new AppError("Missing required fields.");
    if (!cookie) throw new AppError("Cookie is required.");
    this.setHeader("Cookie", cookie);
    this.basePath = `/api/workspaces/${encodeURIComponent(workspaceSlug)}`;
  }
}
