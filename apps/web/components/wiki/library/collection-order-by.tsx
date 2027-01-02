/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@makeplane/propel/components/menu";
import { Button as ButtonElement } from "@makeplane/propel/elements/button";
import { SortAscendingOutline, SortDescendingOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { TPageCollectionSortKey } from "@plane/types";
// hooks
import { usePageCollection } from "@/hooks/store/use-page-collection";

export const CollectionOrderByDropdown = observer(function CollectionOrderByDropdown() {
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { sort, updateSort } = usePageCollection();
  // derived values
  const options: { key: TPageCollectionSortKey; text: string }[] = [
    { key: "manual", text: t("common.order_by.manual") },
    { key: "name", text: t("wiki.collection_name") },
    { key: "last_activity", text: t("wiki.last_activity") },
    { key: "owner", text: t("wiki.owner") },
    { key: "page_count", text: t("wiki.page_count") },
  ];
  const SortIcon = sort.order === "asc" ? SortAscendingOutline : SortDescendingOutline;

  return (
    <Menu>
      <MenuTrigger render={<ButtonElement variant="secondary" size="md" stretch="auto" />}>
        <SortIcon className="size-3" />
        {t("wiki.sort_by")}
      </MenuTrigger>
      <MenuContent side="bottom" align="end">
        {options.map((option) => (
          <MenuItem
            key={option.key}
            label={option.text}
            selected={sort.key === option.key}
            onClick={() => updateSort({ key: option.key })}
          />
        ))}
        <MenuSeparator />
        <MenuItem
          label={t("common.sort.asc")}
          selected={sort.order === "asc"}
          onClick={() => updateSort({ order: "asc" })}
        />
        <MenuItem
          label={t("common.sort.desc")}
          selected={sort.order === "desc"}
          onClick={() => updateSort({ order: "desc" })}
        />
      </MenuContent>
    </Menu>
  );
});
