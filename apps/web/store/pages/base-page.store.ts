/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { unset, set } from "lodash-es";
import { makeObservable, observable, runInAction, action, computed } from "mobx";
import { computedFn } from "mobx-utils";
// types
import type { TPage, TPageFilters, TPageNavigationTabs, TPageScope } from "@plane/types";
// services
import type { PageService } from "@/services/page";
// store
import type { CoreRootStore } from "../root.store";
import type { TPageInstance } from "./base-page";

type TLoader = "init-loader" | "mutation-loader" | undefined;

type TError = { title: string; description: string };

export interface IBasePageStore<TInstance extends TPageInstance = TPageInstance> {
  // observables
  loader: TLoader;
  data: Record<string, TInstance>; // pageId => Page
  error: TError | undefined;
  filters: TPageFilters;
  /** Whether a deleted page can be restored from a trash. */
  hasTrash: boolean;
  // computed
  isAnyPageAvailable: boolean;
  canCurrentUserCreatePage: boolean;
  // helper actions
  getPageById: (pageId: string) => TInstance | undefined;
  updateFilters: <T extends keyof TPageFilters>(filterKey: T, filterValue: TPageFilters[T]) => void;
  clearAllFilters: () => void;
  // actions
  fetchPagesList: (scope: TPageScope, pageType?: TPageNavigationTabs) => Promise<TPage[] | undefined>;
  fetchPageDetails: (
    scope: TPageScope,
    pageId: string,
    options?: { trackVisit?: boolean }
  ) => Promise<TPage | undefined>;
  createPage: (pageData: Partial<TPage>) => Promise<TPage | undefined>;
  removePage: (params: { pageId: string; shouldSync?: boolean }) => Promise<void>;
}

/**
 * Loading, creating, deleting and filtering pages, wherever they live.
 * Subclasses say where that is, which service reaches it, and add what only their pages have.
 */
export abstract class BasePageStore<
  TData extends TPage,
  TInstance extends TPageInstance,
> implements IBasePageStore<TInstance> {
  // observables
  loader: TLoader = "init-loader";
  data: Record<string, TInstance> = {}; // pageId => Page
  error: TError | undefined = undefined;
  filters: TPageFilters = {
    searchQuery: "",
    sortKey: "updated_at",
    sortBy: "desc",
  };
  abstract readonly hasTrash: boolean;
  // service
  protected abstract readonly service: PageService<TData>;

  constructor(protected rootStore: CoreRootStore) {
    makeObservable(this, {
      // observables
      loader: observable.ref,
      data: observable,
      error: observable,
      filters: observable,
      // computed
      isAnyPageAvailable: computed,
      // helper actions
      updateFilters: action,
      clearAllFilters: action,
      // actions
      fetchPagesList: action,
      fetchPageDetails: action,
      createPage: action,
      removePage: action,
    });
  }

  /** Where pages are created and deleted: read from the current route. */
  protected abstract get currentScope(): TPageScope | undefined;

  /** Whether pages of that type are already displayed, so that a refresh does not blank the screen. */
  protected abstract hasPages(pageType: TPageNavigationTabs): boolean;

  protected abstract createInstance(page: TData): TInstance;

  abstract get canCurrentUserCreatePage(): boolean;

  /**
   * @description check if any page is available
   */
  get isAnyPageAvailable() {
    if (this.loader) return true;
    return Object.keys(this.data).length > 0;
  }

  /**
   * @description get the page store by id
   * @param {string} pageId
   */
  getPageById = computedFn((pageId: string) => this.data?.[pageId] || undefined);

  updateFilters = <T extends keyof TPageFilters>(filterKey: T, filterValue: TPageFilters[T]) => {
    runInAction(() => {
      set(this.filters, [filterKey], filterValue);
    });
  };

  /**
   * @description clear all the filters
   */
  clearAllFilters = () =>
    runInAction(() => {
      set(this.filters, ["filters"], {});
    });

  /**
   * @description fetch all the pages
   */
  fetchPagesList = async (scope: TPageScope, pageType?: TPageNavigationTabs) => {
    try {
      if (!scope.workspaceSlug) return undefined;

      runInAction(() => {
        this.loader = pageType && this.hasPages(pageType) ? `mutation-loader` : `init-loader`;
        this.error = undefined;
      });

      const pages = await this.service.fetchAll(scope);
      runInAction(() => {
        for (const page of pages) {
          if (page?.id) {
            const existingPage = this.getPageById(page.id);
            if (existingPage) {
              // If page already exists, update all fields except name

              const { name, ...otherFields } = page;
              existingPage.mutateProperties(otherFields, false);
            } else {
              // If new page, create a new instance with all data
              set(this.data, [page.id], this.createInstance(page));
            }
          }
        }
        this.loader = undefined;
      });

      return pages;
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to fetch the pages, Please try again later.",
        };
      });
      throw error;
    }
  };

  /**
   * @description fetch the details of a page
   * @param {string} pageId
   */
  fetchPageDetails = async (scope: TPageScope, pageId: string, options?: { trackVisit?: boolean }) => {
    const { trackVisit } = options || {};
    try {
      if (!scope.workspaceSlug || !pageId) return undefined;

      const currentPageId = this.getPageById(pageId);
      runInAction(() => {
        this.loader = currentPageId ? `mutation-loader` : `init-loader`;
        this.error = undefined;
      });

      const page = await this.service.fetchById(scope, pageId, trackVisit ?? true);

      runInAction(() => {
        if (page?.id) {
          const pageInstance = this.getPageById(page.id);
          if (pageInstance) {
            pageInstance.mutateProperties(page, false);
          } else {
            set(this.data, [page.id], this.createInstance(page));
          }
        }
        this.loader = undefined;
      });

      return page;
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to fetch the page, Please try again later.",
        };
      });
      throw error;
    }
  };

  /**
   * @description create a page
   * @param {Partial<TPage>} pageData
   */
  createPage = async (pageData: Partial<TPage>) => {
    try {
      const scope = this.currentScope;
      if (!scope) return undefined;

      runInAction(() => {
        this.loader = "mutation-loader";
        this.error = undefined;
      });

      const page = await this.service.create(scope, pageData as Partial<TData>);
      runInAction(() => {
        if (page?.id) set(this.data, [page.id], this.createInstance(page));
        this.loader = undefined;
      });

      return page;
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to create a page, Please try again later.",
        };
      });
      throw error;
    }
  };

  /**
   * @description delete a page
   * @param {string} pageId
   */
  removePage = async ({ pageId, shouldSync = true }: { pageId: string; shouldSync?: boolean }) => {
    try {
      const scope = this.currentScope;
      if (!scope || !pageId) return undefined;

      if (shouldSync) await this.service.remove(scope, pageId);
      runInAction(() => {
        unset(this.data, [pageId]);
        if (this.rootStore.favorite.entityMap[pageId]) this.rootStore.favorite.removeFavoriteFromStore(pageId);
      });
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to delete a page, Please try again later.",
        };
      });
      throw error;
    }
  };
}
