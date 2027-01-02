/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { DeleteOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
// components
import { ContentWrapper } from "@/components/core/content-wrapper";
import { PageHead } from "@/components/core/page-title";
import { WikiHeader } from "@/components/wiki/header";
import { WikiTrashRoot } from "@/components/wiki/trash/root";

export default function WikiTrashPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHead title={t("wiki.trash")} />
      <WikiHeader label={t("wiki.trash")} icon={<DeleteOutline className="size-4 text-tertiary" />} />
      <ContentWrapper>
        <WikiTrashRoot />
      </ContentWrapper>
    </>
  );
}
