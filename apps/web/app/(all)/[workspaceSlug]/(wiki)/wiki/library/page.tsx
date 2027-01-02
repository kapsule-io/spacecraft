/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { LibraryOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
// components
import { ContentWrapper } from "@/components/core/content-wrapper";
import { PageHead } from "@/components/core/page-title";
import { WikiHeader } from "@/components/wiki/header";
import { WikiLibraryRoot } from "@/components/wiki/library/root";

export default function WikiLibraryPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHead title={t("wiki.library")} />
      <WikiHeader label={t("wiki.library")} icon={<LibraryOutline className="size-4 text-tertiary" />} />
      <ContentWrapper>
        <WikiLibraryRoot />
      </ContentWrapper>
    </>
  );
}
