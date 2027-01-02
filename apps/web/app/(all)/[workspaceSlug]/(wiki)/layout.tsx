/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { Outlet } from "react-router";
import useSWR from "swr";
// plane imports
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
// components
import { NotAuthorizedView } from "@/components/auth-screens/not-authorized-view";
import { ProjectsAppPowerKProvider } from "@/components/power-k/projects-app-provider";
import { AppSidebarShell } from "@/components/sidebar/app-sidebar-shell";
import { WikiSidebar } from "@/components/wiki/sidebar/root";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { usePageCollection } from "@/hooks/store/use-page-collection";
import { useUserPermissions } from "@/hooks/store/user";
// local imports
import type { Route } from "./+types/layout";

function WikiLayout({ params }: Route.ComponentProps) {
  const { workspaceSlug } = params;
  // store hooks
  const { allowPermissions } = useUserPermissions();
  const { fetchPagesList } = usePageStore(EPageStoreType.WORKSPACE);
  const { fetchCollections } = usePageCollection();
  // derived values
  const canAccessWiki = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.WORKSPACE,
    workspaceSlug
  );
  // the sidebar and every screen of the wiki read these two lists
  useSWR(canAccessWiki ? `WIKI_COLLECTIONS_${workspaceSlug}` : null, () => fetchCollections(workspaceSlug));
  useSWR(canAccessWiki ? `WIKI_PAGES_${workspaceSlug}` : null, () => fetchPagesList({ workspaceSlug }, "public"));

  if (!canAccessWiki) return <NotAuthorizedView section="general" />;

  return (
    <>
      <ProjectsAppPowerKProvider />
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-subtle">
        <div id="full-screen-portal" className="absolute inset-0 w-full" />
        <div className="relative flex size-full overflow-hidden">
          <AppSidebarShell>
            <WikiSidebar />
          </AppSidebarShell>
          <main className="relative flex h-full w-full flex-col overflow-hidden bg-surface-1">
            <Outlet />
          </main>
        </div>
      </div>
    </>
  );
}

export default observer(WikiLayout);
