/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IconGlyph } from "@makeplane/propel/components/icon";
// plane imports
import { Breadcrumbs } from "@plane/blocks/breadcrumb";
import type { ISvgIcons } from "@plane/blocks/icons";
import { Header } from "@plane/blocks/layout";
import { useTranslation } from "@plane/i18n";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";

type Props = {
  i18nLabel: string;
  icon: IconGlyph | React.FC<ISvgIcons>;
};

/** Header of a workspace or project settings page: the icon and name of its sidebar item. */
export function SettingsPageHeader(props: Props) {
  const { i18nLabel, icon: Icon } = props;
  // translation
  const { t } = useTranslation();

  return (
    <Header>
      <Header.LeftItem>
        <div className="flex items-center gap-2">
          <Breadcrumbs>
            <Breadcrumbs.Item
              component={<BreadcrumbLink label={t(i18nLabel)} icon={<Icon className="size-4 text-tertiary" />} />}
            />
          </Breadcrumbs>
        </div>
      </Header.LeftItem>
    </Header>
  );
}
