/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { DocumentationOutline } from "@makeplane/propel/icons";

/** Shown for a collection without a logo. */
export const COLLECTION_ICON = DocumentationOutline;

/** Opens the library with the collection expanded. */
export const getCollectionLink = (workspaceSlug: string, collectionId: string) =>
  `/${workspaceSlug}/wiki/library?collection=${collectionId}`;
