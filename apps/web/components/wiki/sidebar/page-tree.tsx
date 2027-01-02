/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { AddOutline, PagesOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import { getPageName, getRootPages, getSubPages } from "@plane/utils";
// components
import { PageActions } from "@/components/pages/dropdowns";
// hooks
import { EPageStoreType } from "@/hooks/store";
import { useCreateWikiPage } from "@/hooks/use-create-wiki-page";
// store
import type { TWikiPageInstance } from "@/store/pages/wiki-page";
// local imports
import { WikiSidebarRow } from "./row";

type TWikiPageTree = {
  /** Every page of the section, at any depth. */
  pages: TWikiPageInstance[];
  /** Shows what is under this page instead of the whole tree. */
  parentId?: string;
};

export const WikiPageTree = observer(function WikiPageTree({ pages, parentId }: TWikiPageTree) {
  const displayedPages = parentId ? getSubPages(pages, parentId) : getRootPages(pages);
  return (
    <>
      {displayedPages.map((page) => (
        <WikiPageTreeItem key={page.id} page={page} pages={pages} />
      ))}
    </>
  );
});

type TWikiPageTreeItem = {
  page: TWikiPageInstance;
  pages: TWikiPageInstance[];
};

const WikiPageTreeItem = observer(function WikiPageTreeItem({ page, pages }: TWikiPageTreeItem) {
  // refs
  const rowRef = useRef<HTMLDivElement | null>(null);
  // states
  const [isOpen, setIsOpen] = useState(true);
  // router
  const { pageId } = useParams();
  // plane hooks
  const { t } = useTranslation();
  const { canCreateWikiPage, createWikiPage, isCreating } = useCreateWikiPage();
  // derived values
  const { access, archived_at, id, logo_props, name, getRedirectionLink } = page;
  if (!id) return null;
  const hasSubPages = getSubPages(pages, id).length > 0;

  return (
    <WikiSidebarRow
      rowRef={rowRef}
      href={getRedirectionLink()}
      isActive={pageId === id}
      label={getPageName(name, t("untitled"))}
      logoProps={logo_props}
      DefaultIcon={PagesOutline}
      isOpen={isOpen && hasSubPages}
      onToggle={hasSubPages ? () => setIsOpen((prev) => !prev) : undefined}
      actions={
        <>
          {canCreateWikiPage && !archived_at && (
            <IconButton
              variant="ghost"
              size="xs"
              icon={<Icon icon={AddOutline} />}
              aria-label={t("wiki.new_sub_page")}
              disabled={isCreating}
              onClick={() => {
                setIsOpen(true);
                void createWikiPage({ access, parent_id: id });
              }}
            />
          )}
          <PageActions
            optionsOrder={[
              "open-in-new-tab",
              "copy-link",
              "make-a-copy",
              "move",
              "toggle-lock",
              "toggle-access",
              "archive-restore",
              "delete",
            ]}
            page={page}
            parentRef={rowRef}
            storeType={EPageStoreType.WORKSPACE}
          />
        </>
      }
    >
      <WikiPageTree pages={pages} parentId={id} />
    </WikiSidebarRow>
  );
});
