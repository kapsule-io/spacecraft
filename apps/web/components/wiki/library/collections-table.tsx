/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Sortable } from "@plane/blocks/common";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
// components
import { PageLoader } from "@/components/pages/loaders/page-loader";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { usePageCollection } from "@/hooks/store/use-page-collection";
// local imports
import { COLLECTION_COLUMNS, CollectionRow } from "./collection-row";

type Props = {
  /** Opened from a link to that collection. */
  openCollectionId: string | null;
};

export const CollectionsTable = observer(function CollectionsTable({ openCollectionId }: Props) {
  // states
  const [openIds, setOpenIds] = useState<string[]>([]);
  // router
  const { workspaceSlug } = useParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { canCurrentUserManageCollection, getFilteredCollections, isLoaded, reorderCollection, sort } =
    usePageCollection();
  const { filters } = usePageStore(EPageStoreType.WORKSPACE);
  // derived values
  const collections = getFilteredCollections();
  // dragging writes the manual order, so the whole list has to be displayed in that order
  const isReorderable = sort.key === "manual" && sort.order === "asc" && !filters.searchQuery && collections.length > 1;

  useEffect(() => {
    if (openCollectionId) setOpenIds((prev) => (prev.includes(openCollectionId) ? prev : [...prev, openCollectionId]));
  }, [openCollectionId]);

  const handleReorder = async (collectionId: string, orderedIds: string[]) => {
    try {
      await reorderCollection(workspaceSlug?.toString() ?? "", collectionId, orderedIds);
    } catch {
      setToast({ type: "error", title: t("error"), message: t("something_went_wrong") });
    }
  };

  if (!isLoaded) return <PageLoader />;

  if (collections.length === 0) return <EmptyStateDetailed assetKey="search" title={t("wiki.empty.collections")} />;

  const renderRow = (collection: (typeof collections)[number]) => (
    <CollectionRow
      key={collection.id}
      collection={collection}
      isDraggable={isReorderable && canCurrentUserManageCollection(collection)}
      isOpen={openIds.includes(collection.id)}
      onToggle={() =>
        setOpenIds((prev) =>
          prev.includes(collection.id) ? prev.filter((id) => id !== collection.id) : [...prev, collection.id]
        )
      }
    />
  );

  return (
    <div className="min-w-fit px-page-x">
      <div className={`${COLLECTION_COLUMNS} border-b border-subtle py-3 text-body-xs-medium text-tertiary`}>
        <span className="pl-7">{t("wiki.collection")}</span>
        <span>{t("wiki.owner")}</span>
        <span>{t("common.pages")}</span>
        <span>{t("wiki.access")}</span>
        <span>{t("wiki.last_activity")}</span>
        <span />
      </div>
      {isReorderable ? (
        <Sortable
          data={collections}
          keyExtractor={(collection) => collection.id}
          onChange={(orderedCollections, movedCollection) => {
            if (movedCollection && canCurrentUserManageCollection(movedCollection))
              void handleReorder(
                movedCollection.id,
                orderedCollections.map((collection) => collection.id)
              );
          }}
          render={renderRow}
        />
      ) : (
        collections.map(renderRow)
      )}
    </div>
  );
});
