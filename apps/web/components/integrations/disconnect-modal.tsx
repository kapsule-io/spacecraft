/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
// plane imports
import { ConfirmDialog } from "@plane/blocks/dialog";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TIntegrationProvider } from "@plane/types";
// services
import { IntegrationService } from "@/services/integrations";
// local imports
import { INTEGRATION_PROVIDER_DETAILS } from "./provider-details";

const integrationService = new IntegrationService();

type Props = {
  accountName: string;
  isOpen: boolean;
  onClose: () => void;
  /** Runs once the account is disconnected. */
  onDisconnect: () => Promise<unknown>;
  provider: TIntegrationProvider;
  workspaceSlug: string;
};

export function DisconnectIntegrationModal(props: Props) {
  const { accountName, isOpen, onClose, onDisconnect, provider, workspaceSlug } = props;
  // states
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  // plane hooks
  const { t } = useTranslation();
  // derived values
  const { name } = INTEGRATION_PROVIDER_DETAILS[provider];

  const handleDisconnect = async () => {
    setIsDisconnecting(true);
    try {
      await integrationService.disconnect(workspaceSlug, provider);
      onClose();
      await onDisconnect();
    } catch {
      setToast({ type: "error", title: t("error"), message: t("integrations.disconnect_error") });
    } finally {
      setIsDisconnecting(false);
    }
  };

  return (
    <ConfirmDialog
      isOpen={isOpen}
      handleClose={onClose}
      handleSubmit={handleDisconnect}
      isSubmitting={isDisconnecting}
      title={t("integrations.disconnect_title", { provider: name })}
      content={t("integrations.disconnect_description", { account: accountName, provider: name })}
      primaryButtonText={{ default: t("integrations.disconnect"), loading: t("integrations.disconnecting") }}
    />
  );
}
