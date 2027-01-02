/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { ConfirmDialog } from "@plane/blocks/dialog";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TPageCollection } from "@plane/types";
// hooks
import { usePageCollection } from "@/hooks/store/use-page-collection";

type Props = {
  collection: TPageCollection;
  isOpen: boolean;
  onClose: () => void;
};

export const DeleteCollectionModal = observer(function DeleteCollectionModal(props: Props) {
  const { collection, isOpen, onClose } = props;
  // router
  const { workspaceSlug } = useParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { collections, removeCollection } = usePageCollection();
  // states
  const [isDeleting, setIsDeleting] = useState(false);
  // derived values
  const defaultCollection = collections.find((item) => item.is_default);

  const handleDelete = async () => {
    if (!workspaceSlug) return;
    setIsDeleting(true);
    try {
      await removeCollection(workspaceSlug.toString(), collection.id);
      onClose();
    } catch {
      setToast({ type: "error", title: t("error"), message: t("something_went_wrong") });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <ConfirmDialog
      handleClose={onClose}
      handleSubmit={() => void handleDelete()}
      isSubmitting={isDeleting}
      isOpen={isOpen}
      title={t("wiki.delete_collection")}
      content={t("wiki.delete_collection_description", {
        name: collection.name,
        target: defaultCollection?.name ?? "",
      })}
    />
  );
});
