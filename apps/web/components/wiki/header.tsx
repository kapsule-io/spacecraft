/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ComponentProps } from "react";
// plane imports
import { Breadcrumbs } from "@plane/blocks/breadcrumb";
import { Header } from "@plane/blocks/layout";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";
import { AppHeader } from "@/components/core/app-header";

type Props = Pick<ComponentProps<typeof BreadcrumbLink>, "icon" | "label">;

/** The header of the wiki screens that are not a page. */
export function WikiHeader({ icon, label }: Props) {
  return (
    <AppHeader
      header={
        <Header>
          <Header.LeftItem>
            <Breadcrumbs>
              <Breadcrumbs.Item component={<BreadcrumbLink label={label} icon={icon} isLast />} isLast />
            </Breadcrumbs>
          </Header.LeftItem>
        </Header>
      }
    />
  );
}
