/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { sortBy } from "lodash-es";
// plane imports
import type {
  TPage,
  TPageFilterProps,
  TPageFiltersSortBy,
  TPageFiltersSortKey,
  TPageNavigationTabs,
  TPageScope,
  TWikiPage,
} from "@plane/types";
// local imports
import { getDate } from "./datetime";
import { satisfiesDateFilter } from "./filter";

/**
 * @description filters pages based on the page type
 * @param {TPageNavigationTabs} pageType
 * @param {TPage[]} pages
 * @returns {TPage[]}
 */
export const filterPagesByPageType = (pageType: TPageNavigationTabs, pages: TPage[]): TPage[] =>
  pages.filter((page) => {
    if (pageType === "public") return page.access === 0 && !page.archived_at;
    if (pageType === "private") return page.access === 1 && !page.archived_at;
    if (pageType === "archived") return page.archived_at;
    return true;
  });

/**
 * @description orders pages based on their status
 * @param {TPage[]} pages
 * @param {TPageFiltersSortKey | undefined} sortByKey
 * @param {TPageFiltersSortBy} sortByOrder
 * @returns {TPage[]}
 */
export const orderPages = (
  pages: TPage[],
  sortByKey: TPageFiltersSortKey | undefined,
  sortByOrder: TPageFiltersSortBy
): TPage[] => {
  let orderedPages: TPage[] = [];
  if (pages.length === 0 || !sortByKey) return [];

  if (sortByKey === "name") {
    orderedPages = sortBy(pages, [(m) => m.name?.toLowerCase()]);
    if (sortByOrder === "desc") orderedPages = orderedPages.toReversed();
  }
  if (sortByKey === "created_at") {
    orderedPages = sortBy(pages, [(m) => m.created_at]);
    if (sortByOrder === "desc") orderedPages = orderedPages.toReversed();
  }
  if (sortByKey === "updated_at") {
    orderedPages = sortBy(pages, [(m) => m.updated_at]);
    if (sortByOrder === "desc") orderedPages = orderedPages.toReversed();
  }

  return orderedPages;
};

/**
 * @description filters pages based on the filters
 * @param {TPage} page
 * @param {TPageFilterProps | undefined} filters
 * @returns {boolean}
 */
export const shouldFilterPage = (
  page: Pick<TPage, "owned_by" | "is_favorite"> & { created_at: TPage["created_at"] | string },
  filters: TPageFilterProps | undefined
): boolean => {
  let fallsInFilters = true;
  Object.keys(filters ?? {}).forEach((key) => {
    const filterKey = key as keyof TPageFilterProps;
    if (filterKey === "created_by" && filters?.created_by && filters.created_by.length > 0)
      fallsInFilters = fallsInFilters && filters.created_by.includes(`${page.owned_by}`);
    if (filterKey === "created_at" && filters?.created_at && filters.created_at.length > 0) {
      const createdDate = getDate(page.created_at);
      filters?.created_at.forEach((dateFilter) => {
        fallsInFilters = fallsInFilters && !!createdDate && satisfiesDateFilter(createdDate, dateFilter);
      });
    }
  });
  if (filters?.favorites && !page.is_favorite) fallsInFilters = false;

  return fallsInFilters;
};

/**
 * @description returns the name of the project after checking for untitled page
 * @param {string | undefined} name
 * @param {string} untitledLabel - Translated label for a page without a name
 * @returns {string}
 */
export const getPageName = (name: string | undefined, untitledLabel: string) => {
  if (name === undefined) return "";
  if (!name || name.trim() === "") return untitledLabel;
  return name;
};

/**
 * @description returns the path of a page, or of the page list when there is no page id
 * @param {TPageScope} scope - A project, or the workspace wiki when it names no project
 * @param {string | undefined} pageId
 * @returns {string}
 */
export const getPageLink = ({ workspaceSlug, projectId }: TPageScope, pageId?: string): string => {
  const listLink = projectId ? `/${workspaceSlug}/projects/${projectId}/pages` : `/${workspaceSlug}/wiki`;
  return pageId ? `${listLink}/${pageId}` : listLink;
};

type TPageTreeNode = Pick<TWikiPage, "id" | "parent_id">;

/**
 * @description returns the pages to show at the top of a page tree. A sub-page whose parent is not in the list
 * (archived, private, or in another collection) is one of them, so that no page is ever hidden.
 * @param {T[]} pages
 * @returns {T[]}
 */
export const getRootPages = <T extends TPageTreeNode>(pages: T[]): T[] => {
  const pageIds = new Set(pages.map((page) => page.id));
  return pages.filter((page) => !page.parent_id || !pageIds.has(page.parent_id));
};

/**
 * @description returns the pages of the list right under the given page
 * @param {T[]} pages
 * @param {string} parentId
 * @returns {T[]}
 */
export const getSubPages = <T extends TPageTreeNode>(pages: T[], parentId: string): T[] =>
  pages.filter((page) => page.parent_id === parentId);

/**
 * @description returns a page id followed by those of every page under it
 * @param {T[]} pages
 * @param {string} pageId
 * @returns {string[]}
 */
export const getPageTreeIds = <T extends TPageTreeNode>(pages: T[], pageId: string): string[] => [
  pageId,
  ...getSubPages(pages, pageId).flatMap((page) => (page.id ? getPageTreeIds(pages, page.id) : [])),
];
