/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { SettingsOutline } from "@makeplane/propel/icons";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@makeplane/propel/components/context-menu";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
// components
import { AppSidebarItem } from "@/components/sidebar/sidebar-item";
// hooks
import { useAppRailPreferences } from "@/hooks/use-navigation-preferences";
import { useWorkspacePaths } from "@/hooks/use-workspace-paths";
// local imports
import { AppSidebarItemsRoot } from "./items-root";

export const AppRailRoot = observer(() => {
  // router
  const { workspaceSlug } = useParams();
  const { isSettingsPath } = useWorkspacePaths();
  // translation
  const { t } = useTranslation();
  // preferences
  const { preferences, updateDisplayMode } = useAppRailPreferences();
  // derived values
  const showLabel = preferences.displayMode === "icon_with_label";
  const railWidth = showLabel ? "4.5rem" : "3rem";

  return (
    <div
      className="z-[26] hidden h-full flex-shrink-0 bg-canvas transition-all duration-300 ease-in-out md:block"
      style={{ width: railWidth }}
    >
      <ContextMenu>
        <ContextMenuTrigger render={<div className="h-full" />}>
          <div className="flex h-full flex-col justify-between gap-4 px-1 py-3">
            <div
              className={cn("flex flex-col", {
                "gap-4": showLabel,
                "gap-3": !showLabel,
              })}
            >
              <AppSidebarItemsRoot showLabel={showLabel} />
              <div className="mx-2 border-t border-strong" />
              <AppSidebarItem
                item={{
                  label: t("settings"),
                  icon: <SettingsOutline className="size-5" />,
                  href: `/${workspaceSlug}/settings`,
                  isActive: isSettingsPath,
                  showLabel,
                }}
              />
            </div>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem
            onClick={() => updateDisplayMode("icon_only")}
            label={t("sidebar.app_rail.icon_only")}
            selected={preferences.displayMode === "icon_only"}
          />
          <ContextMenuItem
            onClick={() => updateDisplayMode("icon_with_label")}
            label={t("sidebar.app_rail.icon_with_name")}
            selected={preferences.displayMode === "icon_with_label"}
          />
        </ContextMenuContent>
      </ContextMenu>
    </div>
  );
});
