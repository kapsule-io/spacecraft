/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { LockOutline } from "@makeplane/propel/icons";
import { Breadcrumbs } from "@plane/blocks/breadcrumb";
import { Header } from "@plane/blocks/layout";
import { EPageAccess } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";
import { SwitcherIcon } from "@/components/common/switcher-label";
import { PageHeaderActions } from "@/components/pages/header/actions";
import { PageSwitcher } from "@/components/pages/header/page-switcher";
import { PageSyncingBadge } from "@/components/pages/header/syncing-badge";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { usePageCollection } from "@/hooks/store/use-page-collection";
// local imports
import { COLLECTION_ICON, getCollectionLink } from "./helper";

const storeType = EPageStoreType.WORKSPACE;

export const WikiPageHeader = observer(function WikiPageHeader() {
  // router
  const { pageId, workspaceSlug } = useParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { getCollectionPages, getPageById, privatePages } = usePageStore(storeType);
  const { getCollectionById } = usePageCollection();
  // derived values
  const page = getPageById(pageId?.toString() ?? "");
  if (!page) return null;
  const isPrivate = page.access === EPageAccess.PRIVATE;
  const collection = getCollectionById(page.collection_id ?? "");
  const siblingPages = isPrivate ? privatePages : getCollectionPages(page.collection_id ?? "");

  return (
    <Header>
      <Header.LeftItem>
        <Breadcrumbs>
          {isPrivate && (
            <Breadcrumbs.Item
              component={
                <BreadcrumbLink
                  label={t("common.access.private")}
                  href={`/${workspaceSlug}/wiki/library?tab=private`}
                  icon={<LockOutline className="size-4 text-tertiary" />}
                />
              }
            />
          )}
          {!isPrivate && collection && (
            <Breadcrumbs.Item
              component={
                <BreadcrumbLink
                  label={collection.name}
                  href={getCollectionLink(workspaceSlug?.toString() ?? "", collection.id)}
                  icon={<SwitcherIcon logo_props={collection.logo_props} LabelIcon={COLLECTION_ICON} size={16} />}
                />
              }
            />
          )}
          <Breadcrumbs.Item
            component={
              <PageSwitcher
                page={page}
                pageIds={siblingPages.flatMap((sibling) => sibling.id ?? [])}
                storeType={storeType}
              />
            }
            isLast
          />
        </Breadcrumbs>
      </Header.LeftItem>
      <Header.RightItem>
        <PageSyncingBadge syncStatus={page.isSyncingWithServer} />
        <PageHeaderActions page={page} storeType={storeType} />
      </Header.RightItem>
    </Header>
  );
});
