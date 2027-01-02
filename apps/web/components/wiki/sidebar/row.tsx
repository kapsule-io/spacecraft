/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ComponentProps, ReactNode, RefObject } from "react";
import Link from "next/link";
// plane imports
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { ListItem, ListItemLabel } from "@makeplane/propel/components/list";
import { ListItemLink } from "@makeplane/propel/elements/list";
import { ChevronRightOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
// components
import { SwitcherIcon } from "@/components/common/switcher-label";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";

type Props = {
  /** Controls shown on hover, at the end of the row. */
  actions?: ReactNode;
  badge?: ReactNode;
  children?: ReactNode;
  DefaultIcon: ComponentProps<typeof SwitcherIcon>["LabelIcon"];
  href: string;
  isActive?: boolean;
  isOpen: boolean;
  label: string;
  logoProps: ComponentProps<typeof SwitcherIcon>["logo_props"];
  /** Left out when there is nothing under the row. */
  onToggle?: () => void;
  rowRef?: RefObject<HTMLDivElement | null>;
};

/** A link of the wiki sidebar, with the rows nested under it. */
export function WikiSidebarRow(props: Props) {
  const { actions, badge, children, DefaultIcon, href, isActive, isOpen, label, logoProps, onToggle, rowRef } = props;
  const { t } = useTranslation();
  const { toggleSidebar } = useAppTheme();

  return (
    <div>
      <div ref={rowRef}>
        <ListItem density="comfortable" render={<div className="group/wiki-row" />}>
          <ListItemLink
            href={href}
            render={<Link href={href} />}
            onClick={() => {
              if (window.innerWidth < 768) toggleSidebar();
            }}
            aria-current={isActive ? "page" : undefined}
          >
            <span className="grid size-4 shrink-0 place-items-center">
              <SwitcherIcon logo_props={logoProps} LabelIcon={DefaultIcon} size={16} />
            </span>
            <ListItemLabel>{label}</ListItemLabel>
            {badge}
          </ListItemLink>
          <div className="hidden shrink-0 items-center group-focus-within/wiki-row:flex group-hover/wiki-row:flex has-[[data-popup-open]]:flex">
            {onToggle && (
              <IconButton
                variant="ghost"
                size="xs"
                icon={
                  <Icon
                    icon={<ChevronRightOutline className={cn("transition-transform", { "rotate-90": isOpen })} />}
                  />
                }
                aria-label={isOpen ? t("wiki.collapse", { name: label }) : t("wiki.expand", { name: label })}
                aria-expanded={isOpen}
                onClick={onToggle}
              />
            )}
            {actions}
          </div>
        </ListItem>
      </div>
      {isOpen && children && <div className="ml-4 border-l border-subtle pl-1.5">{children}</div>}
    </div>
  );
}
