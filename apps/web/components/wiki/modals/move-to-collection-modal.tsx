/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { ListItem, ListItemLabel } from "@makeplane/propel/components/list";
import { ListItemButton } from "@makeplane/propel/elements/list";
import { TickOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
// components
import { SwitcherIcon } from "@/components/common/switcher-label";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { usePageCollection } from "@/hooks/store/use-page-collection";
// local imports
import { COLLECTION_ICON } from "../helper";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  pageId: string;
};

export const MoveToCollectionModal = observer(function MoveToCollectionModal(props: Props) {
  const { isOpen, onClose, pageId } = props;
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { collections } = usePageCollection();
  const { getPageById, movePageToCollection } = usePageStore(EPageStoreType.WORKSPACE);
  // states
  const [isMoving, setIsMoving] = useState(false);
  // derived values
  const currentCollectionId = getPageById(pageId)?.collection_id;

  const handleMove = async (collectionId: string) => {
    setIsMoving(true);
    try {
      await movePageToCollection(pageId, collectionId);
      onClose();
    } catch {
      setToast({ type: "error", title: t("error"), message: t("something_went_wrong") });
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="sm">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>{t("wiki.move_to_collection")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="flex flex-col gap-px pb-2">
              {collections.map((collection) => (
                <ListItem key={collection.id} density="comfortable">
                  <ListItemButton
                    type="button"
                    disabled={isMoving || collection.id === currentCollectionId}
                    onClick={() => void handleMove(collection.id)}
                  >
                    <SwitcherIcon logo_props={collection.logo_props} LabelIcon={COLLECTION_ICON} size={16} />
                    <ListItemLabel>{collection.name}</ListItemLabel>
                    {collection.id === currentCollectionId && <TickOutline className="size-4 shrink-0" />}
                  </ListItemButton>
                </ListItem>
              ))}
            </div>
          </DialogBody>
        </DialogMain>
      </DialogContent>
    </Dialog>
  );
});
