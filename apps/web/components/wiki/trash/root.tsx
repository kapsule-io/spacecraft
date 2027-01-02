/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { PagesOutline } from "@makeplane/propel/icons";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TWikiPage } from "@plane/types";
import { calculateTimeAgo, getPageName } from "@plane/utils";
// components
import type { DataTableColumn } from "@/components/common/data-table";
import { DataTable } from "@/components/common/data-table";
import { SwitcherIcon } from "@/components/common/switcher-label";
import { PageLoader } from "@/components/pages/loaders/page-loader";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useMember } from "@/hooks/store/use-member";
import { useUser, useUserPermissions } from "@/hooks/store/user";

export const WikiTrashRoot = observer(function WikiTrashRoot() {
  // states
  const [restoringId, setRestoringId] = useState<string | undefined>(undefined);
  // router
  const params = useParams();
  const workspaceSlug = params.workspaceSlug?.toString() ?? "";
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { fetchTrash, restorePageFromTrash, trash } = usePageStore(EPageStoreType.WORKSPACE);
  const { getUserDetails } = useMember();
  const { data: currentUser } = useUser();
  const { allowPermissions } = useUserPermissions();
  // derived values
  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE, workspaceSlug);

  const { isLoading } = useSWR(workspaceSlug ? `WIKI_TRASH_${workspaceSlug}` : null, () => fetchTrash(workspaceSlug));

  const handleRestore = async (pageId: string) => {
    setRestoringId(pageId);
    try {
      await restorePageFromTrash(workspaceSlug, pageId);
      setToast({ type: "success", title: t("success"), message: t("wiki.page_restored") });
    } catch {
      setToast({ type: "error", title: t("error"), message: t("something_went_wrong") });
    } finally {
      setRestoringId(undefined);
    }
  };

  if (isLoading && trash.length === 0) return <PageLoader />;

  if (trash.length === 0)
    return (
      <EmptyStateDetailed assetKey="page" title={t("wiki.empty.trash")} description={t("wiki.trash_description")} />
    );

  const columns: DataTableColumn<TWikiPage>[] = [
    {
      key: "name",
      content: t("name"),
      tdRender: (page) => (
        <div className="flex min-w-0 items-center gap-2">
          <SwitcherIcon logo_props={page.logo_props} LabelIcon={PagesOutline} size={16} />
          <span className="truncate text-body-xs-medium text-primary">{getPageName(page.name, t("untitled"))}</span>
        </div>
      ),
    },
    {
      key: "owner",
      content: t("wiki.owner"),
      tdRender: (page) => (
        <span className="text-body-xs-regular text-primary">{getUserDetails(page.owned_by ?? "")?.display_name}</span>
      ),
    },
    {
      key: "deleted_at",
      content: t("wiki.deleted"),
      tdRender: (page) => (
        <span className="text-body-xs-regular text-primary">
          {page.deleted_at ? calculateTimeAgo(page.deleted_at) : ""}
        </span>
      ),
    },
    {
      key: "actions",
      content: "",
      tdRender: (page) =>
        page.id && (isAdmin || page.owned_by === currentUser?.id) ? (
          <div className="flex justify-end">
            <Button
              variant="secondary"
              size="sm"
              stretch="auto"
              label={t("restore")}
              loading={restoringId === page.id}
              onClick={() => void handleRestore(page.id ?? "")}
            />
          </div>
        ) : null,
    },
  ];

  return (
    <div className="flex h-full w-full flex-col gap-4 overflow-y-auto px-page-x py-6">
      <p className="text-body-xs-regular text-tertiary">{t("wiki.trash_description")}</p>
      <DataTable columns={columns} data={trash} keyExtractor={(page) => page.id ?? ""} />
    </div>
  );
});
