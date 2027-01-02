/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TLogoProps } from "../common";
import type { TPage } from "./core";

/** A page of the workspace wiki: it belongs to a collection, and to a parent page when it is a sub-page. */
export type TWikiPage = TPage & {
  collection_id: string | null | undefined;
  parent_id: string | null | undefined;
};

export type TPageCollection = {
  id: string;
  name: string;
  logo_props: TLogoProps | undefined;
  owned_by: string;
  /** Receives the pages created without a collection, and those of a deleted collection. */
  is_default: boolean;
  sort_order: number;
  workspace: string;
  created_at: string;
  updated_at: string;
};

export type TPageCollectionSortKey = "manual" | "name" | "last_activity" | "owner" | "page_count";
