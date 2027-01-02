/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import { useTranslation } from "@plane/i18n";
import { calculateTotalFilters } from "@plane/utils";
// components
import { FiltersDropdown } from "@/components/issues/issue-layouts/filters";
import { PageFiltersSelection } from "@/components/pages/list/filters";
import { PageOrderByDropdown } from "@/components/pages/list/order-by";
import { PageSearchInput } from "@/components/pages/list/search-input";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useMember } from "@/hooks/store/use-member";
// store
import type { TWikiPageTab } from "@/store/pages/wiki-page.store";
// local imports
import { CollectionFormModal } from "../modals/collection-form-modal";
import { useModal } from "../use-modal";
import { CollectionOrderByDropdown } from "./collection-order-by";
import { CollectionsTable } from "./collections-table";
import { WikiPagesList } from "./pages-list";

type TLibraryTab = "collections" | TWikiPageTab;

export const WikiLibraryRoot = observer(function WikiLibraryRoot() {
  // router
  const { workspaceSlug } = useParams();
  const searchParams = useSearchParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { filters, updateFilters } = usePageStore(EPageStoreType.WORKSPACE);
  const {
    workspace: { workspaceMemberIds },
  } = useMember();
  // states
  const collectionModal = useModal();
  // derived values
  const tabs: { key: TLibraryTab; text: string }[] = [
    { key: "collections", text: t("wiki.collections") },
    { key: "recent", text: t("wiki.recent") },
    { key: "favorites", text: t("favorites") },
    { key: "private", text: t("common.access.private") },
  ];
  const openCollectionId = searchParams.get("collection");
  const activeTab = tabs.find((tab) => tab.key === searchParams.get("tab"))?.key ?? "collections";

  // a search belongs to the visit of the library it was typed in
  useEffect(() => () => updateFilters("searchQuery", ""), [updateFilters]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <CollectionFormModal isOpen={collectionModal.isOpen} onClose={collectionModal.close} />
      <div className="px-page-x pt-6">
        <h1 className="text-h3-semibold text-primary">{t("wiki.library")}</h1>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-subtle px-page-x pt-3">
        {/* the tabs fill their container, which would push the actions to the next line */}
        <div className="w-fit">
          <Tabs variant="underline" value={activeTab}>
            <TabsList aria-label={t("wiki.library")}>
              {tabs.map((tab) => (
                <Tab
                  key={tab.key}
                  value={tab.key}
                  label={tab.text}
                  nativeButton={false}
                  render={<Link href={`/${workspaceSlug}/wiki/library?tab=${tab.key}`} />}
                />
              ))}
            </TabsList>
          </Tabs>
        </div>
        <div className="flex items-center gap-2 pb-2">
          <PageSearchInput
            searchQuery={filters.searchQuery}
            updateSearchQuery={(value) => updateFilters("searchQuery", value)}
          />
          <FiltersDropdown
            iconOnly
            title={t("common.filters")}
            placement="bottom-end"
            isFiltersApplied={calculateTotalFilters(filters.filters ?? {}) !== 0}
          >
            <PageFiltersSelection
              filters={filters}
              handleFiltersUpdate={updateFilters}
              memberIds={workspaceMemberIds ?? undefined}
              showFavorites={activeTab !== "collections"}
            />
          </FiltersDropdown>
          {activeTab === "collections" ? (
            <CollectionOrderByDropdown />
          ) : (
            <PageOrderByDropdown
              sortBy={filters.sortBy}
              sortKey={filters.sortKey}
              onChange={(value) => {
                if (value.key) updateFilters("sortKey", value.key);
                if (value.order) updateFilters("sortBy", value.order);
              }}
            />
          )}
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("wiki.new_collection")}
            onClick={collectionModal.open}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {activeTab === "collections" ? (
          <CollectionsTable key={openCollectionId} openCollectionId={openCollectionId} />
        ) : (
          <WikiPagesList tab={activeTab} />
        )}
      </div>
    </div>
  );
});
