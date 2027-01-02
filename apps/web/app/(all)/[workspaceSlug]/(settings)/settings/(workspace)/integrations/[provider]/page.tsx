/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
// plane imports
import { Banner } from "@makeplane/propel/components/banner";
import { Icon } from "@makeplane/propel/components/icon";
import { ChevronLeftOutline } from "@makeplane/propel/icons";
import { WORKSPACE_SETTINGS } from "@plane/constants";
import { Skeleton } from "@plane/blocks/skeleton";
import { useTranslation } from "@plane/i18n";
import type { TWorkspaceIntegration } from "@plane/types";
// components
import { PageHead } from "@/components/core/page-title";
import {
  getIntegrationErrorKey,
  INTEGRATION_PROVIDER_DETAILS,
  IntegrationConnectionCard,
  IntegrationStateMappings,
  ProviderLogo,
} from "@/components/integrations";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsPageHeader } from "@/components/settings/page-header";
import { WORKSPACE_SETTINGS_ICONS } from "@/components/settings/workspace/sidebar/item-icon";
// hooks
import { useWorkspace } from "@/hooks/store/use-workspace";
import { useIntegrations } from "@/hooks/use-integrations";
// local imports
import type { Route } from "./+types/page";

function IntegrationDetailsPage({ params }: Route.ComponentProps) {
  // router
  const { provider, workspaceSlug } = params;
  // plane hooks
  const { t } = useTranslation();
  // hooks
  const { integrations, hasError, refreshIntegrations } = useIntegrations(workspaceSlug);
  // derived values
  const integration = integrations?.find((item) => item.provider === provider);
  const isMissing = hasError || (!!integrations && !integration);

  return (
    <SettingsContentWrapper
      header={
        <SettingsPageHeader
          i18nLabel={WORKSPACE_SETTINGS.integrations.i18n_label}
          icon={WORKSPACE_SETTINGS_ICONS.integrations}
        />
      }
    >
      <div className="flex w-full flex-col gap-6">
        <Link
          href={`/${workspaceSlug}/settings/integrations`}
          className="flex w-fit items-center gap-1 text-body-xs-medium text-secondary hover:text-primary"
        >
          <Icon icon={ChevronLeftOutline} />
          {t("integrations.back")}
        </Link>
        {isMissing && <Banner placement="inline" variant="danger" title={t("integrations.load_error")} />}
        {integration && (
          <IntegrationDetails
            integration={integration}
            onDisconnect={refreshIntegrations}
            workspaceSlug={workspaceSlug}
          />
        )}
        {!integration && !isMissing && (
          <Skeleton className="space-y-6">
            <Skeleton.Item height="78px" />
            <Skeleton.Item height="78px" />
          </Skeleton>
        )}
      </div>
    </SettingsContentWrapper>
  );
}

type IntegrationDetailsProps = {
  integration: TWorkspaceIntegration;
  onDisconnect: () => Promise<unknown>;
  workspaceSlug: string;
};

const IntegrationDetails = observer(function IntegrationDetails(props: IntegrationDetailsProps) {
  const { integration, onDisconnect, workspaceSlug } = props;
  // router
  const searchParams = useSearchParams();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { currentWorkspace } = useWorkspace();
  // derived values
  const { name, i18n_description } = INTEGRATION_PROVIDER_DETAILS[integration.provider];
  // The API sends the browser back here with an error when the connection failed
  const connectionError = integration.connection ? null : searchParams.get("error");

  return (
    <>
      <PageHead title={currentWorkspace?.name ? `${currentWorkspace.name} - ${name}` : undefined} />
      <div className="flex items-center gap-4">
        <ProviderLogo provider={integration.provider} />
        <div className="min-w-0">
          <h3 className="text-h5-medium text-primary">{name}</h3>
          <p className="text-body-xs-regular text-tertiary">{t(i18n_description)}</p>
        </div>
      </div>
      {connectionError && (
        <Banner
          placement="inline"
          variant="danger"
          title={t(getIntegrationErrorKey(connectionError), { provider: name })}
        />
      )}
      {/* Connected before the instance had all the credentials, or since one was removed */}
      {integration.connection && !integration.is_configured && (
        <Banner placement="inline" variant="warning" title={t("integrations.errors.not_configured")} />
      )}
      <IntegrationConnectionCard integration={integration} onDisconnect={onDisconnect} workspaceSlug={workspaceSlug} />
      {integration.connection && (
        <IntegrationStateMappings
          // The mappings belong to the connection, not to the provider
          key={integration.connection.id}
          provider={integration.provider}
          workspaceSlug={workspaceSlug}
        />
      )}
    </>
  );
});

export default observer(IntegrationDetailsPage);
