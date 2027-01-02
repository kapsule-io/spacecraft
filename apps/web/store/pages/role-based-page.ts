/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { computed, makeObservable } from "mobx";
// constants
import { EPageAccess, EUserPermissions } from "@plane/constants";
import type { TPage } from "@plane/types";
import { getPageLink } from "@plane/utils";
// plane web store
import type { RootStore } from "@/store/root.store";
// services
import type { PageService } from "@/services/page";
// store
import { BasePage } from "./base-page";
import type { TPageInstance } from "./base-page";

/**
 * A page whose permissions come from the role the current user holds where the page lives.
 * Subclasses only say what that role is: the project's for a project page, the workspace's for a wiki page.
 */
export abstract class RoleBasedPage<T extends TPage = TPage> extends BasePage implements TPageInstance {
  constructor(store: RootStore, page: T, pageService: PageService<T>) {
    // required fields for API calls
    const { workspaceSlug } = store.router;
    const projectId = page.project_ids?.[0];
    const getArgs = () => {
      if (!workspaceSlug || !page.id) throw new Error("Missing required fields.");
      return [{ workspaceSlug, projectId }, page.id] as const;
    };
    // initialize base instance
    super(store, page, {
      update: async (payload) => await pageService.update(...getArgs(), payload as Partial<T>),
      updateDescription: async (document) => {
        await pageService.updateDescription(...getArgs(), document);
      },
      updateAccess: async (payload) => await pageService.updateAccess(...getArgs(), payload),
      lock: async () => await pageService.lock(...getArgs()),
      unlock: async () => await pageService.unlock(...getArgs()),
      archive: async () => await pageService.archive(...getArgs()),
      restore: async () => await pageService.restore(...getArgs()),
      duplicate: async () => await pageService.duplicate(...getArgs()),
    });
    makeObservable(this, {
      // computed
      canCurrentUserAccessPage: computed,
      canCurrentUserEditPage: computed,
      canCurrentUserDuplicatePage: computed,
      canCurrentUserLockPage: computed,
      canCurrentUserChangeAccess: computed,
      canCurrentUserArchivePage: computed,
      canCurrentUserDeletePage: computed,
      canCurrentUserFavoritePage: computed,
      canCurrentUserMovePage: computed,
      isContentEditable: computed,
    });
  }

  /**
   * @description the role of the current logged in user where the page lives
   */
  protected abstract get currentUserRole(): EUserPermissions | undefined;

  /**
   * @description returns true if the current logged in user can access the page
   */
  get canCurrentUserAccessPage() {
    const isPagePublic = this.access === EPageAccess.PUBLIC;
    return isPagePublic || this.isCurrentUserOwner;
  }

  /**
   * @description returns true if the current logged in user can edit the page
   */
  get canCurrentUserEditPage() {
    const { currentUserRole } = this;
    const isPagePublic = this.access === EPageAccess.PUBLIC;
    return (
      (isPagePublic && !!currentUserRole && currentUserRole >= EUserPermissions.MEMBER) ||
      (!isPagePublic && this.isCurrentUserOwner)
    );
  }

  /**
   * @description returns true if the current logged in user can create a duplicate the page
   */
  get canCurrentUserDuplicatePage() {
    const { currentUserRole } = this;
    return !!currentUserRole && currentUserRole >= EUserPermissions.MEMBER;
  }

  /**
   * @description returns true if the current logged in user can lock the page
   */
  get canCurrentUserLockPage() {
    const { currentUserRole } = this;
    return this.isCurrentUserOwner || currentUserRole === EUserPermissions.ADMIN;
  }

  /**
   * @description returns true if the current logged in user can change the access of the page
   */
  get canCurrentUserChangeAccess() {
    const { currentUserRole } = this;
    return this.isCurrentUserOwner || currentUserRole === EUserPermissions.ADMIN;
  }

  /**
   * @description returns true if the current logged in user can archive the page
   */
  get canCurrentUserArchivePage() {
    const { currentUserRole } = this;
    return this.isCurrentUserOwner || currentUserRole === EUserPermissions.ADMIN;
  }

  /**
   * @description returns true if the current logged in user can delete the page
   */
  get canCurrentUserDeletePage() {
    const { currentUserRole } = this;
    return this.isCurrentUserOwner || currentUserRole === EUserPermissions.ADMIN;
  }

  /**
   * @description returns true if the current logged in user can favorite the page
   */
  get canCurrentUserFavoritePage() {
    const { currentUserRole } = this;
    return !!currentUserRole && currentUserRole >= EUserPermissions.MEMBER;
  }

  /**
   * @description returns true if the current logged in user can move the page
   */
  get canCurrentUserMovePage() {
    const { currentUserRole } = this;
    return this.isCurrentUserOwner || currentUserRole === EUserPermissions.ADMIN;
  }

  /**
   * @description returns true if the page can be edited
   */
  get isContentEditable() {
    const { currentUserRole } = this;
    const isOwner = this.isCurrentUserOwner;
    const isPublic = this.access === EPageAccess.PUBLIC;
    const isArchived = this.archived_at;
    const isLocked = this.is_locked;

    return (
      !isArchived &&
      !isLocked &&
      (isOwner || (isPublic && !!currentUserRole && currentUserRole >= EUserPermissions.MEMBER))
    );
  }

  getRedirectionLink = () =>
    getPageLink(
      { workspaceSlug: this.rootStore.router.workspaceSlug ?? "", projectId: this.project_ids?.[0] },
      this.id
    );
}
