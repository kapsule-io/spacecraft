/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { PageDetailsRoot } from "@/components/pages/details/root";
// local imports
import type { Route } from "./+types/page";

export default function ProjectPageDetailsPage({ params }: Route.ComponentProps) {
  const { workspaceSlug, projectId, pageId } = params;
  return <PageDetailsRoot workspaceSlug={workspaceSlug} projectId={projectId} pageId={pageId} />;
}
