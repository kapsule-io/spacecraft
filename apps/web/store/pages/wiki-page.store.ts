/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { action, computed, makeObservable, observable, runInAction } from "mobx";
import { computedFn } from "mobx-utils";
// plane imports
import { EPageAccess, EUserPermissions } from "@plane/constants";
import type { TPageNavigationTabs, TWikiPage } from "@plane/types";
import { filterPagesByPageType, getPageName, getPageTreeIds, orderPages, shouldFilterPage } from "@plane/utils";
// services
import { WikiPageService } from "@/services/page";
// store
import type { CoreRootStore } from "../root.store";
import type { IBasePageStore } from "./base-page.store";
import { BasePageStore } from "./base-page.store";
import type { TWikiPageInstance } from "./wiki-page";
import { WikiPage } from "./wiki-page";

/** The page lists of the library, next to the collections. */
export type TWikiPageTab = "recent" | "favorites" | "private";

const isOnTab: Record<TWikiPageTab, (page: TWikiPageInstance) => boolean> = {
  recent: () => true,
  favorites: (page) => page.is_favorite,
  private: (page) => page.access === EPageAccess.PRIVATE,
};

export interface IWikiPageStore extends IBasePageStore<TWikiPageInstance> {
  // observables
  trash: TWikiPage[];
  // computed
  privatePages: TWikiPageInstance[];
  archivedPages: TWikiPageInstance[];
  // helper actions
  getCollectionPages: (collectionId: string) => TWikiPageInstance[];
  getFilteredPageIds: (tab: TWikiPageTab, untitledLabel: string) => string[];
  // actions
  addPage: (page: TWikiPage) => void;
  movePageToCollection: (pageId: string, collectionId: string) => Promise<void>;
  reassignPages: (fromCollectionId: string, toCollectionId: string) => void;
  fetchTrash: (workspaceSlug: string) => Promise<TWikiPage[]>;
  restorePageFromTrash: (workspaceSlug: string, pageId: string) => Promise<void>;
}

export class WikiPageStore extends BasePageStore<TWikiPage, TWikiPageInstance> implements IWikiPageStore {
  readonly hasTrash = true;
  trash: TWikiPage[] = [];
  // service
  protected readonly service = new WikiPageService();

  constructor(private store: CoreRootStore) {
    super(store);
    makeObservable<WikiPageStore, "pages">(this, {
      // observables
      trash: observable.ref,
      // computed
      pages: computed,
      privatePages: computed,
      archivedPages: computed,
      canCurrentUserCreatePage: computed,
      // actions
      addPage: action,
      movePageToCollection: action,
      reassignPages: action,
      fetchTrash: action,
      restorePageFromTrash: action,
    });
  }

  protected get currentScope() {
    const { workspaceSlug } = this.store.router;
    return workspaceSlug ? { workspaceSlug } : undefined;
  }

  protected hasPages(pageType: TPageNavigationTabs) {
    return filterPagesByPageType(pageType, this.pages).length > 0;
  }

  protected createInstance(page: TWikiPage) {
    return new WikiPage(this.store, page);
  }

  /**
   * @description the wiki pages of the current workspace, in the order they were created
   */
  protected get pages(): TWikiPageInstance[] {
    const workspaceId = this.store.workspaceRoot.currentWorkspace?.id;
    const pages = Object.values(this.data).filter((page) => page.workspace === workspaceId);
    return orderPages(pages, "created_at", "asc") as TWikiPageInstance[];
  }

  get privatePages() {
    return this.pages.filter((page) => !page.archived_at && page.access === EPageAccess.PRIVATE);
  }

  get archivedPages() {
    return this.pages.filter((page) => !!page.archived_at);
  }

  /**
   * @description returns true if the current logged in user can create a wiki page
   */
  get canCurrentUserCreatePage() {
    const { workspaceSlug } = this.store.router;
    const role = workspaceSlug ? this.store.user.permission.getWorkspaceRoleByWorkspaceSlug(workspaceSlug) : undefined;
    return !!role && Number(role) >= EUserPermissions.MEMBER;
  }

  /**
   * @description the pages everyone sees in a collection: private pages have their own section
   * @param {string} collectionId
   */
  getCollectionPages = computedFn((collectionId: string) =>
    this.pages.filter(
      (page) => page.collection_id === collectionId && !page.archived_at && page.access === EPageAccess.PUBLIC
    )
  );

  /**
   * @description the page ids of a library tab, searched, filtered and ordered
   * @param {TWikiPageTab} tab
   * @param {string} untitledLabel - Translated name of unnamed pages, so search matches what the list shows
   */
  getFilteredPageIds = computedFn((tab: TWikiPageTab, untitledLabel: string) => {
    const { filters, searchQuery, sortKey, sortBy } = this.filters;
    const pages = this.pages.filter(
      (page) =>
        !page.archived_at &&
        isOnTab[tab](page) &&
        getPageName(page.name, untitledLabel).toLowerCase().includes(searchQuery.toLowerCase()) &&
        shouldFilterPage(page, filters)
    );
    return orderPages(pages, sortKey, sortBy).flatMap((page) => page.id ?? []);
  });

  addPage = (page: TWikiPage) => {
    if (page.id) this.data[page.id] = this.createInstance(page);
  };

  /**
   * @description move a page to another collection, along with its sub-pages
   * @param {string} pageId
   * @param {string} collectionId
   */
  movePageToCollection = async (pageId: string, collectionId: string) => {
    const scope = this.currentScope;
    if (!scope) return;
    const movedPages = getPageTreeIds(this.pages, pageId).flatMap((id) => this.getPageById(id) ?? []);
    const previousCollectionIds = movedPages.map((page) => page.collection_id);
    runInAction(() => {
      movedPages.forEach((page) => page.mutateProperties({ collection_id: collectionId } as Partial<TWikiPage>));
    });
    try {
      await this.service.update(scope, pageId, { collection_id: collectionId });
    } catch (error) {
      runInAction(() => {
        movedPages.forEach((page, index) =>
          page.mutateProperties({ collection_id: previousCollectionIds[index] } as Partial<TWikiPage>)
        );
      });
      throw error;
    }
  };

  /**
   * @description mirror in the store the pages the server moved when it deleted their collection
   */
  reassignPages = (fromCollectionId: string, toCollectionId: string) => {
    this.pages
      .filter((page) => page.collection_id === fromCollectionId)
      .forEach((page) => page.mutateProperties({ collection_id: toCollectionId } as Partial<TWikiPage>));
  };

  /**
   * @description fetch the deleted pages
   * @param {string} workspaceSlug
   */
  fetchTrash = async (workspaceSlug: string) => {
    const trash = await this.service.fetchTrash(workspaceSlug);
    runInAction(() => {
      this.trash = trash;
    });
    return trash;
  };

  /**
   * @description bring a deleted page back to its collection
   * @param {string} workspaceSlug
   * @param {string} pageId
   */
  restorePageFromTrash = async (workspaceSlug: string, pageId: string) => {
    const page = await this.service.restoreFromTrash(workspaceSlug, pageId);
    runInAction(() => {
      this.trash = this.trash.filter((trashedPage) => trashedPage.id !== pageId);
      this.addPage(page);
    });
  };
}
