/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
// plane imports
import { Collapsible } from "@makeplane/propel/components/collapsible";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { AddOutline } from "@makeplane/propel/icons";
import { useLocalStorage } from "@plane/hooks";

type Props = {
  /** A "+" shown next to the title on hover. */
  action?: { label: string; onClick: () => void };
  children: ReactNode;
  /** Replaces the content when there is nothing to show. */
  emptyMessage?: string;
  /** Remembers whether the section is open. */
  storageKey: string;
  title: string;
};

export function WikiSidebarSection(props: Props) {
  const { action, children, emptyMessage, storageKey, title } = props;
  const { storedValue: isOpen, setValue: setIsOpen } = useLocalStorage<boolean>(storageKey, true);

  return (
    <Collapsible
      placement="sidebar"
      render={<div className="group/wiki-section" />}
      open={!!isOpen}
      onOpenChange={setIsOpen}
      trigger={<span className="text-body-xs-semibold whitespace-nowrap text-tertiary">{title}</span>}
      trailing={
        action ? (
          <span className="text-placeholder opacity-0 group-focus-within/wiki-section:opacity-100 group-hover/wiki-section:opacity-100">
            <IconButton
              variant="ghost"
              size="xs"
              icon={<Icon icon={AddOutline} />}
              aria-label={action.label}
              onClick={action.onClick}
            />
          </span>
        ) : undefined
      }
    >
      <div className="flex w-full flex-col gap-px">
        {emptyMessage ? (
          <p className="px-2 py-1.5 text-center text-body-xs-regular text-placeholder">{emptyMessage}</p>
        ) : (
          children
        )}
      </div>
    </Collapsible>
  );
}
