/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { AddOutline, BuildingOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { TPageCollection } from "@plane/types";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useCreateWikiPage } from "@/hooks/use-create-wiki-page";
// local imports
import { CollectionActions } from "../collection-actions";
import { COLLECTION_ICON, getCollectionLink } from "../helper";
import { WikiPageTree } from "./page-tree";
import { WikiSidebarRow } from "./row";

type Props = {
  collection: TPageCollection;
};

export const WikiSidebarCollection = observer(function WikiSidebarCollection({ collection }: Props) {
  // states
  const [isOpen, setIsOpen] = useState(true);
  // router
  const { workspaceSlug } = useParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { getCollectionPages } = usePageStore(EPageStoreType.WORKSPACE);
  const { canCreateWikiPage, createWikiPage, isCreating } = useCreateWikiPage();
  // derived values
  const pages = getCollectionPages(collection.id);

  return (
    <WikiSidebarRow
      href={getCollectionLink(workspaceSlug?.toString() ?? "", collection.id)}
      label={collection.name}
      logoProps={collection.logo_props}
      DefaultIcon={COLLECTION_ICON}
      badge={<BuildingOutline className="size-3.5 shrink-0 text-tertiary" aria-label={t("common.workspace")} />}
      isOpen={isOpen && pages.length > 0}
      onToggle={pages.length > 0 ? () => setIsOpen((prev) => !prev) : undefined}
      actions={
        <>
          {canCreateWikiPage && (
            <IconButton
              variant="ghost"
              size="xs"
              icon={<Icon icon={AddOutline} />}
              aria-label={t("wiki.new_page")}
              disabled={isCreating}
              onClick={() => {
                setIsOpen(true);
                void createWikiPage({ collection_id: collection.id });
              }}
            />
          )}
          <CollectionActions collection={collection} />
        </>
      }
    >
      <WikiPageTree pages={pages} />
    </WikiSidebarRow>
  );
});
