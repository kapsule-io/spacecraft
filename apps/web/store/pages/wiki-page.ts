/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { computed, makeObservable, observable } from "mobx";
// constants
import type { EUserPermissions } from "@plane/constants";
import type { TWikiPage } from "@plane/types";
// plane web store
import type { RootStore } from "@/store/root.store";
// services
import { WikiPageService } from "@/services/page";
// store
import type { TPageInstance } from "./base-page";
import { RoleBasedPage } from "./role-based-page";

const wikiPageService = new WikiPageService();

export type TWikiPageInstance = TPageInstance & Pick<TWikiPage, "collection_id" | "parent_id">;

export class WikiPage extends RoleBasedPage<TWikiPage> implements TWikiPageInstance {
  collection_id: string | null | undefined;
  parent_id: string | null | undefined;

  constructor(store: RootStore, page: TWikiPage) {
    super(store, page, wikiPageService);
    this.collection_id = page.collection_id;
    this.parent_id = page.parent_id;
    // the copy shows up in the lists right away
    const { duplicate } = this.services;
    this.services.duplicate = async () => {
      const copy = (await duplicate()) as TWikiPage;
      store.wikiPages.addPage(copy);
      return copy;
    };
    makeObservable<WikiPage, "currentUserRole">(this, {
      // page properties
      collection_id: observable.ref,
      parent_id: observable.ref,
      // computed
      currentUserRole: computed,
    });
  }

  /**
   * @description the role of the current user in the workspace
   */
  protected get currentUserRole(): EUserPermissions | undefined {
    const { workspaceSlug } = this.rootStore.router;
    if (!workspaceSlug) return;
    return this.rootStore.user.permission.getWorkspaceRoleByWorkspaceSlug(workspaceSlug) as
      | EUserPermissions
      | undefined;
  }
}
