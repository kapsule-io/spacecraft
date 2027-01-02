/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { orderBy, set, unset } from "lodash-es";
import { action, computed, makeObservable, observable, runInAction } from "mobx";
import { computedFn } from "mobx-utils";
// plane imports
import { EUserPermissions } from "@plane/constants";
import type { TPageCollection, TPageCollectionSortKey, TPageFiltersSortBy } from "@plane/types";
import { shouldFilterPage } from "@plane/utils";
// services
import { PageCollectionService } from "@/services/page";
// store
import type { CoreRootStore } from "../root.store";

type TCollectionSort = { key: TPageCollectionSortKey; order: TPageFiltersSortBy };

const SORT_ORDER_GAP = 10000;

export interface IPageCollectionStore {
  // observables
  isLoaded: boolean;
  data: Record<string, TPageCollection>;
  sort: TCollectionSort;
  // computed
  collections: TPageCollection[];
  // helper actions
  getCollectionById: (collectionId: string) => TPageCollection | undefined;
  getLastActivity: (collection: TPageCollection) => string;
  getFilteredCollections: () => TPageCollection[];
  canCurrentUserManageCollection: (collection: TPageCollection) => boolean;
  updateSort: (sort: Partial<TCollectionSort>) => void;
  // actions
  fetchCollections: (workspaceSlug: string) => Promise<TPageCollection[]>;
  createCollection: (workspaceSlug: string, data: Partial<TPageCollection>) => Promise<TPageCollection>;
  updateCollection: (workspaceSlug: string, collectionId: string, data: Partial<TPageCollection>) => Promise<void>;
  reorderCollection: (workspaceSlug: string, collectionId: string, orderedIds: string[]) => Promise<void>;
  removeCollection: (workspaceSlug: string, collectionId: string) => Promise<void>;
}

export class PageCollectionStore implements IPageCollectionStore {
  // observables
  isLoaded = false;
  data: Record<string, TPageCollection> = {};
  sort: TCollectionSort = { key: "manual", order: "asc" };
  // service
  private service = new PageCollectionService();

  constructor(private store: CoreRootStore) {
    makeObservable(this, {
      // observables
      isLoaded: observable.ref,
      data: observable,
      sort: observable,
      // computed
      collections: computed,
      // actions
      updateSort: action,
      fetchCollections: action,
      createCollection: action,
      updateCollection: action,
      reorderCollection: action,
      removeCollection: action,
    });
  }

  /**
   * @description the collections of the current workspace, in the order the workspace gave them
   */
  get collections() {
    const workspaceId = this.store.workspaceRoot.currentWorkspace?.id;
    return orderBy(
      Object.values(this.data).filter((collection) => collection.workspace === workspaceId),
      "sort_order"
    );
  }

  getCollectionById = computedFn((collectionId: string) => this.data[collectionId]);

  /**
   * @description when a page of the collection last changed, or the collection itself when it is empty
   */
  getLastActivity = computedFn((collection: TPageCollection) => {
    const pages = this.store.wikiPages.getCollectionPages(collection.id);
    const dates = pages.flatMap((page) => (page.updated_at ? [String(page.updated_at)] : []));
    return orderBy(dates, (date) => new Date(date).getTime(), "desc")[0] ?? collection.updated_at;
  });

  /**
   * @description the collections of the library: same search and filters as its page lists, and their own order
   */
  getFilteredCollections = computedFn(() => {
    const { filters, searchQuery } = this.store.wikiPages.filters;
    const collections = this.collections.filter(
      (collection) =>
        collection.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        // a collection cannot be a favorite
        shouldFilterPage({ ...collection, is_favorite: false }, { ...filters, favorites: false })
    );
    const sortValue: Record<TPageCollectionSortKey, (collection: TPageCollection) => string | number> = {
      manual: (collection) => collection.sort_order,
      name: (collection) => collection.name.toLowerCase(),
      last_activity: (collection) => new Date(this.getLastActivity(collection)).getTime(),
      owner: (collection) =>
        this.store.memberRoot.getUserDetails(collection.owned_by)?.display_name?.toLowerCase() ?? "",
      page_count: (collection) => this.store.wikiPages.getCollectionPages(collection.id).length,
    };
    return orderBy(collections, sortValue[this.sort.key], this.sort.order);
  });

  /**
   * @description returns true if the current logged in user can edit, move or delete the collection
   */
  canCurrentUserManageCollection = computedFn((collection: TPageCollection) => {
    const { workspaceSlug } = this.store.router;
    if (collection.owned_by === this.store.user.data?.id) return true;
    const role = workspaceSlug ? this.store.user.permission.getWorkspaceRoleByWorkspaceSlug(workspaceSlug) : undefined;
    return Number(role) === EUserPermissions.ADMIN;
  });

  updateSort = (sort: Partial<TCollectionSort>) => {
    this.sort = { ...this.sort, ...sort };
  };

  fetchCollections = async (workspaceSlug: string) => {
    const collections = await this.service.fetchAll(workspaceSlug);
    runInAction(() => {
      collections.forEach((collection) => set(this.data, [collection.id], collection));
      this.isLoaded = true;
    });
    return collections;
  };

  createCollection = async (workspaceSlug: string, data: Partial<TPageCollection>) => {
    const collection = await this.service.create(workspaceSlug, data);
    runInAction(() => {
      set(this.data, [collection.id], collection);
    });
    return collection;
  };

  updateCollection = async (workspaceSlug: string, collectionId: string, data: Partial<TPageCollection>) => {
    const previousCollection = this.data[collectionId];
    runInAction(() => {
      set(this.data, [collectionId], { ...previousCollection, ...data });
    });
    try {
      const collection = await this.service.update(workspaceSlug, collectionId, data);
      runInAction(() => {
        set(this.data, [collectionId], collection);
      });
    } catch (error) {
      runInAction(() => {
        set(this.data, [collectionId], previousCollection);
      });
      throw error;
    }
  };

  /**
   * @description place a collection between its new neighbors
   * @param {string[]} orderedIds - Ids of the collections from first to last, the moved one at its new place
   */
  reorderCollection = async (workspaceSlug: string, collectionId: string, orderedIds: string[]) => {
    const index = orderedIds.indexOf(collectionId);
    const previous = this.data[orderedIds[index - 1]]?.sort_order;
    const next = this.data[orderedIds[index + 1]]?.sort_order;
    if (previous === undefined && next === undefined) return;
    const sortOrder =
      previous === undefined
        ? next - SORT_ORDER_GAP
        : next === undefined
          ? previous + SORT_ORDER_GAP
          : (previous + next) / 2;
    await this.updateCollection(workspaceSlug, collectionId, { sort_order: sortOrder });
  };

  /**
   * @description delete a collection; its pages go to the default one
   */
  removeCollection = async (workspaceSlug: string, collectionId: string) => {
    await this.service.remove(workspaceSlug, collectionId);
    const defaultCollection = this.collections.find((collection) => collection.is_default);
    runInAction(() => {
      if (defaultCollection) this.store.wikiPages.reassignPages(collectionId, defaultCollection.id);
      unset(this.data, [collectionId]);
    });
  };
}
