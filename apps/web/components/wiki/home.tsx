/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { ContentWrapper } from "@plane/blocks/layout";
// components
import { UserGreetingsView } from "@/components/home/user-greetings";
import { RecentActivityWidget } from "@/components/home/widgets/recents";
import { StickiesWidget } from "@/components/stickies/widget";
// hooks
import { useUser } from "@/hooks/store/user";

export const WikiHomeRoot = observer(function WikiHomeRoot() {
  const { workspaceSlug } = useParams();
  const { data: currentUser } = useUser();

  if (!workspaceSlug) return null;

  return (
    <ContentWrapper className="mx-auto scrollbar-hide gap-6 bg-surface-1 px-page-x">
      <div className="mx-auto flex w-full max-w-[750px] flex-col gap-10">
        {currentUser && <UserGreetingsView user={currentUser} />}
        <RecentActivityWidget
          workspaceSlug={workspaceSlug.toString()}
          presetFilter="workspace_page"
          showFilterSelect={false}
        />
        <StickiesWidget />
      </div>
    </ContentWrapper>
  );
});
