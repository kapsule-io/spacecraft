/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
// plane imports
import { AnchorButton } from "@makeplane/propel/components/anchor-button";
import { Button } from "@makeplane/propel/components/button";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TIntegrationProvider, TWorkspaceIntegration } from "@plane/types";
// services
import { IntegrationService } from "@/services/integrations";
// local imports
import { DisconnectIntegrationModal } from "./disconnect-modal";
import { getIntegrationErrorKey, INTEGRATION_PROVIDER_DETAILS } from "./provider-details";

const integrationService = new IntegrationService();

type Props = {
  integration: TWorkspaceIntegration;
  onDisconnect: () => Promise<unknown>;
  workspaceSlug: string;
};

const CARD_CLASS_NAME =
  "flex flex-col gap-4 rounded-lg border border-subtle p-4 sm:flex-row sm:items-center sm:justify-between";

/** The connected account, or the button that connects one. */
export function IntegrationConnectionCard(props: Props) {
  const { integration, onDisconnect, workspaceSlug } = props;
  const { connection, is_configured: isConfigured, provider } = integration;

  if (!connection) return <ConnectCard provider={provider} isConfigured={isConfigured} workspaceSlug={workspaceSlug} />;

  return (
    <ConnectedCard
      provider={provider}
      connection={connection}
      onDisconnect={onDisconnect}
      workspaceSlug={workspaceSlug}
    />
  );
}

type ConnectCardProps = {
  isConfigured: boolean;
  provider: TIntegrationProvider;
  workspaceSlug: string;
};

function ConnectCard(props: ConnectCardProps) {
  const { isConfigured, provider, workspaceSlug } = props;
  // states
  const [isConnecting, setIsConnecting] = useState(false);
  // plane hooks
  const { t } = useTranslation();
  // derived values
  const { name } = INTEGRATION_PROVIDER_DETAILS[provider];

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const { redirect_url } = await integrationService.connect(workspaceSlug, provider);
      // The button keeps loading until the browser leaves the page
      window.location.assign(redirect_url);
    } catch (error) {
      setIsConnecting(false);
      setToast({
        type: "error",
        title: t("error"),
        message: t(getIntegrationErrorKey((error as { error?: unknown } | undefined)?.error), { provider: name }),
      });
    }
  };

  return (
    <div className={CARD_CLASS_NAME}>
      <div className="min-w-0">
        <h4 className="text-body-sm-medium text-primary">{t("integrations.connect_title", { provider: name })}</h4>
        <p className="text-body-xs-regular text-tertiary">
          {isConfigured
            ? t("integrations.connect_description", { provider: name })
            : t("integrations.errors.not_configured")}
        </p>
      </div>
      <Button
        variant="primary"
        size="md"
        stretch="auto"
        label={t("integrations.connect")}
        loading={isConnecting}
        disabled={!isConfigured}
        onClick={() => void handleConnect()}
      />
    </div>
  );
}

type ConnectedCardProps = Pick<Props, "onDisconnect" | "workspaceSlug"> & {
  connection: NonNullable<TWorkspaceIntegration["connection"]>;
  provider: TIntegrationProvider;
};

function ConnectedCard(props: ConnectedCardProps) {
  const { connection, onDisconnect, provider, workspaceSlug } = props;
  // states
  const [isDisconnectModalOpen, setIsDisconnectModalOpen] = useState(false);
  // plane hooks
  const { t } = useTranslation();
  // derived values
  const { name } = INTEGRATION_PROVIDER_DETAILS[provider];

  return (
    <div className={CARD_CLASS_NAME}>
      <DisconnectIntegrationModal
        accountName={connection.account_name}
        isOpen={isDisconnectModalOpen}
        onClose={() => setIsDisconnectModalOpen(false)}
        onDisconnect={onDisconnect}
        provider={provider}
        workspaceSlug={workspaceSlug}
      />
      <div className="flex min-w-0 items-center gap-3">
        {connection.account_avatar_url && (
          <img src={connection.account_avatar_url} alt="" className="size-9 shrink-0 rounded-md" />
        )}
        <div className="min-w-0">
          <h4 className="truncate text-body-sm-medium text-primary">{connection.account_name}</h4>
          {connection.manage_url && (
            <AnchorButton
              variant="secondary"
              size="sm"
              href={connection.manage_url}
              external
              label={t("integrations.manage", { provider: name })}
            />
          )}
        </div>
      </div>
      <Button
        variant="secondary"
        size="md"
        stretch="auto"
        label={t("integrations.disconnect")}
        onClick={() => setIsDisconnectModalOpen(true)}
      />
    </div>
  );
}
