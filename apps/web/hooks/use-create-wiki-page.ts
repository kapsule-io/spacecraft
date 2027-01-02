/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useState } from "react";
import { useParams } from "next/navigation";
// plane imports
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TWikiPage } from "@plane/types";
import { getPageLink } from "@plane/utils";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useAppRouter } from "@/hooks/use-app-router";

type TNewPage = Partial<Pick<TWikiPage, "access" | "collection_id" | "parent_id">>;

/** Creates an untitled wiki page and opens it. Without a collection, the page goes to the default one. */
export const useCreateWikiPage = () => {
  const { t } = useTranslation();
  const router = useAppRouter();
  const { workspaceSlug } = useParams();
  const { createPage, canCurrentUserCreatePage } = usePageStore(EPageStoreType.WORKSPACE);
  const [isCreating, setIsCreating] = useState(false);

  const createWikiPage = useCallback(
    async (data: TNewPage = {}) => {
      setIsCreating(true);
      try {
        const page = await createPage(data);
        if (page?.id) router.push(getPageLink({ workspaceSlug: workspaceSlug?.toString() ?? "" }, page.id));
      } catch {
        setToast({ type: "error", title: t("error"), message: t("wiki.page_create_error") });
      } finally {
        setIsCreating(false);
      }
    },
    [createPage, router, t, workspaceSlug]
  );

  return { canCreateWikiPage: canCurrentUserCreatePage, createWikiPage, isCreating };
};
