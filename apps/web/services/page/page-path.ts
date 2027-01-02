/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TPageScope } from "@plane/types";

/** The same endpoints serve the pages of a project and those of the workspace wiki. */
export const getPagesPath = ({ workspaceSlug, projectId }: TPageScope): string =>
  projectId ? `/api/workspaces/${workspaceSlug}/projects/${projectId}/pages` : `/api/workspaces/${workspaceSlug}/pages`;
