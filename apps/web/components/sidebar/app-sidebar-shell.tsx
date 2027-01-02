/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactElement } from "react";
import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { SIDEBAR_WIDTH } from "@plane/constants";
import { useLocalStorage } from "@plane/hooks";
// components
import { ResizableSidebar } from "@/components/sidebar/resizable-sidebar";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";

type Props = {
  children: ReactElement;
  extendedSidebar?: ReactElement;
  isExtendedSidebarOpened?: boolean;
};

/** The resizable, collapsible column every app puts its sidebar in. Its width and state are shared between apps. */
export const AppSidebarShell = observer(function AppSidebarShell(props: Props) {
  const { children, extendedSidebar, isExtendedSidebarOpened } = props;
  // store hooks
  const { sidebarCollapsed, toggleSidebar, sidebarPeek, toggleSidebarPeek, isAnySidebarDropdownOpen } = useAppTheme();
  const { storedValue, setValue } = useLocalStorage("sidebarWidth", SIDEBAR_WIDTH);
  // states
  const [sidebarWidth, setSidebarWidth] = useState<number>(storedValue ?? SIDEBAR_WIDTH);

  return (
    <ResizableSidebar
      showPeek={sidebarPeek}
      defaultWidth={storedValue ?? 250}
      width={sidebarWidth}
      setWidth={setSidebarWidth}
      defaultCollapsed={sidebarCollapsed}
      peekDuration={1500}
      onWidthChange={(width) => setValue(width)}
      onCollapsedChange={toggleSidebar}
      isCollapsed={sidebarCollapsed}
      toggleCollapsed={toggleSidebar}
      togglePeek={toggleSidebarPeek}
      extendedSidebar={extendedSidebar}
      isAnyExtendedSidebarExpanded={isExtendedSidebarOpened}
      isAnySidebarDropdownOpen={isAnySidebarDropdownOpen}
    >
      {children}
    </ResizableSidebar>
  );
});
