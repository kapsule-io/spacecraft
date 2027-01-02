/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { useTranslation } from "@plane/i18n";
// components
import { ListLayout } from "@/components/core/list";
import { PageListBlock } from "@/components/pages/list/block";
import { PageLoader } from "@/components/pages/loaders/page-loader";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
// store
import type { TWikiPageTab } from "@/store/pages/wiki-page.store";

type Props = {
  tab: TWikiPageTab;
};

export const WikiPagesList = observer(function WikiPagesList({ tab }: Props) {
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { getFilteredPageIds, loader } = usePageStore(EPageStoreType.WORKSPACE);
  // derived values
  const pageIds = getFilteredPageIds(tab, t("untitled"));

  if (loader === "init-loader") return <PageLoader />;

  if (pageIds.length === 0) return <EmptyStateDetailed assetKey="page" title={t("wiki.empty.pages")} />;

  return (
    <ListLayout>
      {pageIds.map((pageId) => (
        <PageListBlock key={pageId} pageId={pageId} storeType={EPageStoreType.WORKSPACE} />
      ))}
    </ListLayout>
  );
});
