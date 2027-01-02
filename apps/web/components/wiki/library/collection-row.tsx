/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { Avatar } from "@makeplane/propel/components/avatar";
import { ChevronRightOutline, DragDropOutline, GlobeOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { TPageCollection } from "@plane/types";
import { calculateTimeAgo, cn, getFileURL } from "@plane/utils";
// components
import { SwitcherIcon } from "@/components/common/switcher-label";
import { PageListBlock } from "@/components/pages/list/block";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useMember } from "@/hooks/store/use-member";
import { usePageCollection } from "@/hooks/store/use-page-collection";
// local imports
import { CollectionActions } from "../collection-actions";
import { COLLECTION_ICON } from "../helper";

/** Shared with the header row, so that the columns line up. */
export const COLLECTION_COLUMNS =
  "grid grid-cols-[minmax(14rem,1fr)_minmax(8rem,12rem)_5rem_8rem_9rem_2.5rem] items-center gap-3";

type Props = {
  collection: TPageCollection;
  isDraggable: boolean;
  isOpen: boolean;
  onToggle: () => void;
};

export const CollectionRow = observer(function CollectionRow(props: Props) {
  const { collection, isDraggable, isOpen, onToggle } = props;
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { getLastActivity } = usePageCollection();
  const { getCollectionPages } = usePageStore(EPageStoreType.WORKSPACE);
  const { getUserDetails } = useMember();
  // derived values
  const pages = getCollectionPages(collection.id);
  const owner = getUserDetails(collection.owned_by);

  return (
    <div className="group/collection border-b border-subtle">
      <div className={cn(COLLECTION_COLUMNS, "relative py-2.5 text-body-xs-regular text-primary")}>
        {isDraggable && (
          <DragDropOutline className="absolute top-1/2 -left-4 size-4 -translate-y-1/2 cursor-grab text-placeholder opacity-0 group-hover/collection:opacity-100" />
        )}
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 text-left"
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          <ChevronRightOutline
            className={cn("size-4 shrink-0 text-tertiary transition-transform", { "rotate-90": isOpen })}
          />
          <span className="grid size-5 shrink-0 place-items-center">
            <SwitcherIcon logo_props={collection.logo_props} LabelIcon={COLLECTION_ICON} size={16} />
          </span>
          <span className="truncate text-body-xs-medium">{collection.name}</span>
        </button>
        <span className="flex min-w-0 items-center gap-2">
          <Avatar
            alt={owner?.display_name}
            fallback={owner?.display_name?.[0]?.toUpperCase()}
            src={getFileURL(owner?.avatar_url ?? "")}
            size="2xs"
          />
          <span className="truncate">{owner?.display_name}</span>
        </span>
        <span>{pages.length}</span>
        <span className="flex items-center gap-1.5">
          <GlobeOutline className="size-3.5 shrink-0 text-tertiary" />
          <span className="truncate">{t("common.workspace")}</span>
        </span>
        <span>{calculateTimeAgo(getLastActivity(collection))}</span>
        <span className="flex justify-end">
          <CollectionActions collection={collection} />
        </span>
      </div>
      {isOpen && (
        <div className="border-t border-subtle pl-7">
          {pages.length === 0 && (
            <p className="py-3 text-body-xs-regular text-placeholder">{t("wiki.empty.collection")}</p>
          )}
          {pages.map(
            (page) => page.id && <PageListBlock key={page.id} pageId={page.id} storeType={EPageStoreType.WORKSPACE} />
          )}
        </div>
      )}
    </div>
  );
});
