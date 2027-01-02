/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { DeleteOutline, EditOutline, LinkOutline, MoreHorizontalOutline, NewTabOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TPageCollection } from "@plane/types";
import { copyUrlToClipboard } from "@plane/utils";
// hooks
import { usePageCollection } from "@/hooks/store/use-page-collection";
// local imports
import { getCollectionLink } from "./helper";
import { CollectionFormModal } from "./modals/collection-form-modal";
import { DeleteCollectionModal } from "./modals/delete-collection-modal";
import { useModal } from "./use-modal";

type Props = {
  collection: TPageCollection;
};

/** The "…" menu of a collection. */
export const CollectionActions = observer(function CollectionActions({ collection }: Props) {
  // router
  const { workspaceSlug } = useParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { canCurrentUserManageCollection } = usePageCollection();
  // states
  const editModal = useModal();
  const deleteModal = useModal();
  // derived values
  const canManage = canCurrentUserManageCollection(collection);
  const link = getCollectionLink(workspaceSlug?.toString() ?? "", collection.id);

  const handleCopyLink = async () => {
    await copyUrlToClipboard(link);
    setToast({ type: "success", title: t("common.link_copied"), message: t("common.link_copied_to_clipboard") });
  };

  return (
    <>
      <CollectionFormModal isOpen={editModal.isOpen} onClose={editModal.close} collection={collection} />
      <DeleteCollectionModal isOpen={deleteModal.isOpen} onClose={deleteModal.close} collection={collection} />
      <Menu>
        <MenuTrigger
          render={
            <IconButton
              variant="ghost"
              size="xs"
              aria-label={t("aria_labels.common.more_actions")}
              icon={<Icon icon={MoreHorizontalOutline} />}
            />
          }
        />
        <MenuContent side="bottom" align="end">
          {canManage && <MenuItem icon={<Icon icon={EditOutline} />} label={t("edit")} onClick={editModal.open} />}
          <MenuItem
            icon={<Icon icon={NewTabOutline} />}
            label={t("open_in_new_tab")}
            onClick={() => window.open(link, "_blank")}
          />
          <MenuItem icon={<Icon icon={LinkOutline} />} label={t("copy_link")} onClick={() => void handleCopyLink()} />
          {canManage && !collection.is_default && (
            <MenuItem
              variant="danger"
              icon={<Icon icon={DeleteOutline} />}
              label={t("delete")}
              onClick={deleteModal.open}
            />
          )}
        </MenuContent>
      </Menu>
    </>
  );
});
