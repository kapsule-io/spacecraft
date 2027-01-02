/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { HomeOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
// components
import { ContentWrapper } from "@/components/core/content-wrapper";
import { PageHead } from "@/components/core/page-title";
import { WikiHeader } from "@/components/wiki/header";
import { WikiHomeRoot } from "@/components/wiki/home";

export default function WikiHomePage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHead title={t("sidebar.home")} />
      <WikiHeader label={t("sidebar.home")} icon={<HomeOutline className="size-4 text-tertiary" />} />
      <ContentWrapper>
        <WikiHomeRoot />
      </ContentWrapper>
    </>
  );
}
