/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams, usePathname } from "next/navigation";
// components
import { AppSidebarShell } from "@/components/sidebar/app-sidebar-shell";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";
// local imports
import { ExtendedAppSidebar } from "./extended-sidebar";
import { AppSidebar } from "./sidebar";

export const ProjectAppSidebar = observer(function ProjectAppSidebar() {
  // store hooks
  const { isExtendedSidebarOpened } = useAppTheme();
  // routes
  const { workspaceSlug } = useParams();
  const pathname = usePathname();
  // derived values
  const isNotificationsPath = pathname.includes(`/${workspaceSlug}/notifications`);

  if (isNotificationsPath) return null;

  return (
    <AppSidebarShell extendedSidebar={<ExtendedAppSidebar />} isExtendedSidebarOpened={isExtendedSidebarOpened}>
      <AppSidebar />
    </AppSidebarShell>
  );
});
