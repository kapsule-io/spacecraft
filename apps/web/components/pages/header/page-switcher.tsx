/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { PagesOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { BreadcrumbNavigationItem } from "@plane/blocks/breadcrumb";
import { BreadcrumbNavigationSelect } from "@plane/blocks/breadcrumb";
import { getPageName } from "@plane/utils";
// components
import { PageAccessIcon } from "@/components/common/page-access-icon";
import { SwitcherIcon, SwitcherLabel } from "@/components/common/switcher-label";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
import type { EPageStoreType } from "@/hooks/store";
import { usePageStore } from "@/hooks/store";
// store
import type { TPageInstance } from "@/store/pages/base-page";

type Props = {
  page: TPageInstance;
  /** The pages to switch to. */
  pageIds: string[];
  storeType: EPageStoreType;
};

/** The last breadcrumb of a page: its name, and a menu to open a page next to it. */
export const PageSwitcher = observer(function PageSwitcher(props: Props) {
  const { page, pageIds, storeType } = props;
  // plane hooks
  const { t } = useTranslation();
  // router
  const router = useAppRouter();
  // store hooks
  const { getPageById } = usePageStore(storeType);

  const switcherOptions = pageIds
    .map<BreadcrumbNavigationItem | undefined>((id) => {
      const _page = id === page.id ? page : getPageById(id);
      if (!_page?.id) return;
      return {
        key: _page.id,
        label: getPageName(_page.name, t("untitled")),
        content: (
          <div className="flex items-center justify-between gap-2">
            <SwitcherLabel
              logo_props={_page.logo_props}
              name={getPageName(_page.name, t("untitled"))}
              LabelIcon={PagesOutline}
            />
            <PageAccessIcon {..._page} />
          </div>
        ),
      };
    })
    .filter((option) => option !== undefined);

  return (
    <BreadcrumbNavigationSelect
      selectedItemKey={page.id ?? ""}
      navigationItems={switcherOptions}
      onChange={(value: string) => {
        const selectedPage = getPageById(value);
        if (selectedPage) router.push(selectedPage.getRedirectionLink());
      }}
      label={getPageName(page.name, t("untitled"))}
      icon={<SwitcherIcon logo_props={page.logo_props} LabelIcon={PagesOutline} size={16} />}
      placeholder={t("pages")}
      searchPlaceholder={t("common.search.label")}
      emptyMessage={t("common.search.no_matches_found")}
      isLast
    />
  );
});
