/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { Banner } from "@makeplane/propel/components/banner";
import { WORKSPACE_SETTINGS } from "@plane/constants";
import { Skeleton } from "@plane/blocks/skeleton";
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";
import { IntegrationCard } from "@/components/integrations";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsPageHeader } from "@/components/settings/page-header";
import { WORKSPACE_SETTINGS_ICONS } from "@/components/settings/workspace/sidebar/item-icon";
import { SettingsHeading } from "@/components/settings/heading";
// hooks
import { useWorkspace } from "@/hooks/store/use-workspace";
import { useIntegrations } from "@/hooks/use-integrations";
// local imports
import type { Route } from "./+types/page";

function IntegrationsPage({ params }: Route.ComponentProps) {
  // router
  const { workspaceSlug } = params;
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { currentWorkspace } = useWorkspace();
  const { integrations, hasError } = useIntegrations(workspaceSlug);
  // derived values
  const pageTitle = currentWorkspace?.name ? `${currentWorkspace.name} - ${t("integrations.integrations")}` : undefined;

  return (
    <SettingsContentWrapper
      header={
        <SettingsPageHeader
          i18nLabel={WORKSPACE_SETTINGS.integrations.i18n_label}
          icon={WORKSPACE_SETTINGS_ICONS.integrations}
        />
      }
    >
      <PageHead title={pageTitle} />
      <div className="flex w-full flex-col gap-6">
        <SettingsHeading title={t("integrations.integrations")} description={t("integrations.description")} />
        {hasError && <Banner placement="inline" variant="danger" title={t("integrations.load_error")} />}
        {integrations?.map((integration) => (
          <IntegrationCard key={integration.provider} integration={integration} workspaceSlug={workspaceSlug} />
        ))}
        {!integrations && !hasError && (
          <Skeleton>
            <Skeleton.Item height="78px" />
          </Skeleton>
        )}
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(IntegrationsPage);
