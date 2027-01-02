/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import Link from "next/link";
// plane imports
import { Badge } from "@makeplane/propel/components/badge";
import { Icon } from "@makeplane/propel/components/icon";
import { ChevronRightOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { TWorkspaceIntegration } from "@plane/types";
// local imports
import { INTEGRATION_PROVIDER_DETAILS } from "./provider-details";
import { ProviderLogo } from "./provider-logo";

type Props = {
  integration: TWorkspaceIntegration;
  workspaceSlug: string;
};

export function IntegrationCard(props: Props) {
  const { integration, workspaceSlug } = props;
  // plane hooks
  const { t } = useTranslation();
  // derived values
  const { name, i18n_description } = INTEGRATION_PROVIDER_DETAILS[integration.provider];

  return (
    <Link
      href={`/${workspaceSlug}/settings/integrations/${integration.provider}`}
      className="flex items-center gap-4 rounded-lg border border-subtle bg-layer-2 p-4 hover:bg-layer-2-hover"
    >
      <ProviderLogo provider={integration.provider} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h4 className="text-body-sm-medium text-primary">{name}</h4>
          {integration.connection && <Badge variant="success" size="xs" label={t("integrations.connected")} />}
        </div>
        <p className="text-body-xs-regular text-tertiary">{t(i18n_description)}</p>
      </div>
      <span className="flex shrink-0 items-center gap-1 text-body-xs-medium text-secondary">
        {t("integrations.configure")}
        <Icon icon={ChevronRightOutline} />
      </span>
    </Link>
  );
}
