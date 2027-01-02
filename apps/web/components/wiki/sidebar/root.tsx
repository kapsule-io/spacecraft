/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
// plane imports
import { EPageAccess } from "@plane/constants";
import { ListItem, ListItemLabel } from "@makeplane/propel/components/list";
import { ListItemLink } from "@makeplane/propel/elements/list";
import { AddPageOutline, DeleteOutline, HomeOutline, LibraryOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
// components
import { SidebarAddButton } from "@/components/sidebar/add-button";
import { SidebarWrapper } from "@/components/sidebar/sidebar-wrapper";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useAppTheme } from "@/hooks/store/use-app-theme";
import { usePageCollection } from "@/hooks/store/use-page-collection";
import { useCreateWikiPage } from "@/hooks/use-create-wiki-page";
// local imports
import { CollectionFormModal } from "../modals/collection-form-modal";
import { useModal } from "../use-modal";
import { WikiSidebarCollection } from "./collection";
import { WikiPageTree } from "./page-tree";
import { WikiSidebarSection } from "./section";

export const WikiSidebar = observer(function WikiSidebar() {
  // router
  const { workspaceSlug } = useParams();
  const pathname = usePathname();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { toggleSidebar } = useAppTheme();
  const { collections } = usePageCollection();
  const { archivedPages, privatePages } = usePageStore(EPageStoreType.WORKSPACE);
  const { canCreateWikiPage, createWikiPage, isCreating } = useCreateWikiPage();
  // states
  const collectionModal = useModal();
  // derived values
  const wikiLink = `/${workspaceSlug}/wiki`;
  const links = {
    home: { href: wikiLink, label: t("sidebar.home"), icon: HomeOutline },
    library: { href: `${wikiLink}/library`, label: t("wiki.library"), icon: LibraryOutline },
    trash: { href: `${wikiLink}/trash`, label: t("wiki.trash"), icon: DeleteOutline },
  };

  const renderLink = ({ href, label, icon: LinkIcon }: (typeof links)[keyof typeof links]) => (
    <ListItem key={href} density="comfortable">
      <ListItemLink
        href={href}
        render={<Link href={href} />}
        onClick={() => {
          if (window.innerWidth < 768) toggleSidebar();
        }}
        aria-current={pathname.replace(/\/$/, "") === href ? "page" : undefined}
      >
        <LinkIcon className="size-4 shrink-0" />
        <ListItemLabel>{label}</ListItemLabel>
      </ListItemLink>
    </ListItem>
  );

  return (
    <SidebarWrapper
      title="Wiki" // i18n-ignore: product name
      quickActions={
        <SidebarAddButton
          label={
            <>
              <AddPageOutline className="size-4" />
              <span className="truncate text-body-sm-medium">{t("wiki.new_page")}</span>
            </>
          }
          onClick={() => void createWikiPage()}
          disabled={!canCreateWikiPage || isCreating}
        />
      }
    >
      <CollectionFormModal isOpen={collectionModal.isOpen} onClose={collectionModal.close} />
      <div className="flex w-full flex-col gap-px">
        {renderLink(links.home)}
        {renderLink(links.library)}
      </div>
      <WikiSidebarSection
        storageKey="wiki_collections_open"
        title={t("wiki.collections")}
        action={{ label: t("wiki.new_collection"), onClick: collectionModal.open }}
      >
        {collections.map((collection) => (
          <WikiSidebarCollection key={collection.id} collection={collection} />
        ))}
      </WikiSidebarSection>
      <WikiSidebarSection
        storageKey="wiki_private_open"
        title={t("common.access.private")}
        action={{
          label: t("wiki.new_private_page"),
          onClick: () => void createWikiPage({ access: EPageAccess.PRIVATE }),
        }}
        emptyMessage={privatePages.length === 0 ? t("wiki.empty.private") : undefined}
      >
        <WikiPageTree pages={privatePages} />
      </WikiSidebarSection>
      <WikiSidebarSection
        storageKey="wiki_archives_open"
        title={t("archives")}
        emptyMessage={archivedPages.length === 0 ? t("wiki.empty.archived") : undefined}
      >
        <WikiPageTree pages={archivedPages} />
      </WikiSidebarSection>
      {renderLink(links.trash)}
    </SidebarWrapper>
  );
});
