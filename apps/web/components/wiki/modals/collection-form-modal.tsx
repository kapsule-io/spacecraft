/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { FormEvent } from "react";
import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TPageCollection } from "@plane/types";
// components
import { LogoNameField } from "@/components/common/logo-name-field";
// hooks
import { usePageCollection } from "@/hooks/store/use-page-collection";
// local imports
import { COLLECTION_ICON } from "../helper";

const MAX_NAME_LENGTH = 255;

type Props = {
  /** Left out to create a collection. */
  collection?: TPageCollection;
  isOpen: boolean;
  onClose: () => void;
};

export function CollectionFormModal(props: Props) {
  const { collection, isOpen, onClose } = props;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="md">
        <CollectionForm collection={collection} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

const CollectionForm = observer(function CollectionForm({ collection, onClose }: Omit<Props, "isOpen">) {
  // router
  const { workspaceSlug } = useParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { createCollection, updateCollection } = usePageCollection();
  // states
  const [name, setName] = useState(collection?.name ?? "");
  const [logoProps, setLogoProps] = useState(collection?.logo_props);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // derived values
  const trimmedName = name.trim();
  const isNameTooLong = trimmedName.length > MAX_NAME_LENGTH;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!workspaceSlug || !trimmedName || isNameTooLong) return;
    const data = { name: trimmedName, logo_props: logoProps };
    setIsSubmitting(true);
    try {
      if (collection) await updateCollection(workspaceSlug.toString(), collection.id, data);
      else await createCollection(workspaceSlug.toString(), data);
      onClose();
    } catch {
      setToast({ type: "error", title: t("error"), message: t("something_went_wrong") });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
      <DialogMain>
        <DialogHeader>
          <DialogHeading>
            <DialogTitle>{collection ? t("wiki.edit_collection") : t("wiki.new_collection")}</DialogTitle>
          </DialogHeading>
        </DialogHeader>
        <DialogBody tabIndex={0}>
          <LogoNameField
            DefaultIcon={COLLECTION_ICON}
            logoProps={logoProps}
            onLogoChange={setLogoProps}
            name={name}
            onNameChange={setName}
            placeholder={t("wiki.collection_name")}
            error={isNameTooLong ? t("wiki.collection_name_too_long", { max: MAX_NAME_LENGTH }) : undefined}
          />
        </DialogBody>
      </DialogMain>
      <DialogActions>
        <Button variant="secondary" size="md" stretch="auto" label={t("cancel")} onClick={onClose} />
        <Button
          variant="primary"
          size="md"
          stretch="auto"
          type="submit"
          label={collection ? t("save") : t("common.create")}
          loading={isSubmitting}
          disabled={!trimmedName || isNameTooLong}
        />
      </DialogActions>
    </form>
  );
});
