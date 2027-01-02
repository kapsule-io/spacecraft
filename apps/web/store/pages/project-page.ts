/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { computed, makeObservable } from "mobx";
// constants
import type { EUserPermissions } from "@plane/constants";
import type { TPage } from "@plane/types";
// plane web store
import type { RootStore } from "@/store/root.store";
// services
import { ProjectPageService } from "@/services/page";
// store
import type { TPageInstance } from "./base-page";
import { RoleBasedPage } from "./role-based-page";

const projectPageService = new ProjectPageService();

export type TProjectPage = TPageInstance;

export class ProjectPage extends RoleBasedPage implements TProjectPage {
  constructor(store: RootStore, page: TPage) {
    super(store, page, projectPageService);
    makeObservable<ProjectPage, "currentUserRole">(this, {
      // computed
      currentUserRole: computed,
    });
  }

  /**
   * @description the highest role of the current user across the projects of the page
   */
  protected get currentUserRole(): EUserPermissions | undefined {
    const { workspaceSlug } = this.rootStore.router;
    if (!workspaceSlug || !this.project_ids?.length) return;
    let highestRole: EUserPermissions | undefined = undefined;
    this.project_ids.map((projectId) => {
      const currentUserProjectRole = this.rootStore.user.permission.getProjectRoleByWorkspaceSlugAndProjectId(
        workspaceSlug?.toString() || "",
        projectId?.toString() || ""
      );
      if (currentUserProjectRole) {
        if (!highestRole) highestRole = currentUserProjectRole;
        else if (currentUserProjectRole > highestRole) highestRole = currentUserProjectRole;
      }
    });
    return highestRole;
  }
}
