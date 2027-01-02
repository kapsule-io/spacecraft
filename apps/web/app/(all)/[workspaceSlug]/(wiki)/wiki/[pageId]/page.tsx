/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// components
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
import { PageDetailsRoot } from "@/components/pages/details/root";
import { WikiPageHeader } from "@/components/wiki/page-header";
// local imports
import type { Route } from "./+types/page";

export default function WikiPageDetailsPage({ params }: Route.ComponentProps) {
  const { workspaceSlug, pageId } = params;

  return (
    <>
      <AppHeader header={<WikiPageHeader />} />
      <ContentWrapper>
        {/* a page keeps its own editor and its own unsaved state */}
        <PageDetailsRoot key={pageId} workspaceSlug={workspaceSlug} pageId={pageId} />
      </ContentWrapper>
    </>
  );
}
