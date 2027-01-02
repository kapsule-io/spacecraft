/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import useSWR from "swr";
// plane imports
import { Skeleton } from "@plane/blocks/skeleton";
import { useTranslation } from "@plane/i18n";
// components
import { PageWrapper } from "@/components/common/page-wrapper";
// hooks
import { useInstance } from "@/hooks/store";
// types
import type { Route } from "./+types/page";
// local
import { GithubAppConfigForm } from "./github-app-form";

const InstanceIntegrationsPage = observer(function InstanceIntegrationsPage(_props: Route.ComponentProps) {
  // plane hooks
  const { t } = useTranslation();
  // store
  const { formattedConfig, fetchInstanceConfigurations } = useInstance();

  useSWR("INSTANCE_CONFIGURATIONS", () => fetchInstanceConfigurations());

  return (
    <PageWrapper
      header={{
        title: t("integrations.integrations"),
        description: t("integrations.admin.description"),
      }}
    >
      {formattedConfig ? (
        <GithubAppConfigForm config={formattedConfig} />
      ) : (
        <Skeleton className="space-y-8">
          <Skeleton.Item height="50px" width="50%" />
          <Skeleton.Item height="50px" width="50%" />
          <Skeleton.Item height="50px" width="50%" />
        </Skeleton>
      )}
    </PageWrapper>
  );
});

export const meta: Route.MetaFunction = () => [
  // i18n-ignore: a route's meta runs outside React, where t() is not available
  { title: "Integrations Settings - God Mode" },
];

export default InstanceIntegrationsPage;
