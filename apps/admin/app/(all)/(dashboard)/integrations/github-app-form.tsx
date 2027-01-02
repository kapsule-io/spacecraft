/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IFormattedInstanceConfiguration, TInstanceGithubAppConfigurationKeys } from "@plane/types";
// components
import { OAuthProviderForm } from "@/components/authentication/oauth-provider-form";
// hooks
import { useOAuthProviderConfigForm } from "@/hooks/use-oauth-provider-config-form";

type Props = {
  config: IFormattedInstanceConfiguration;
};

type GithubAppFormValues = Record<TInstanceGithubAppConfigurationKeys, string>;

/** Credentials of the GitHub App that workspaces connect to, separate from the sign-in OAuth app. */
export function GithubAppConfigForm(props: Props) {
  const { config } = props;
  // plane hooks
  const { t } = useTranslation();
  // form data
  const {
    control,
    formState: { errors },
    onSave,
  } = useOAuthProviderConfigForm<GithubAppFormValues>(
    "GitHub",
    {
      GITHUB_APP_NAME: config["GITHUB_APP_NAME"],
      GITHUB_APP_CLIENT_ID: config["GITHUB_APP_CLIENT_ID"],
      GITHUB_APP_CLIENT_SECRET: config["GITHUB_APP_CLIENT_SECRET"],
      GITHUB_APP_WEBHOOK_SECRET: config["GITHUB_APP_WEBHOOK_SECRET"],
    },
    t("integrations.admin.saved")
  );

  const originURL = API_BASE_URL || (typeof window !== "undefined" ? window.location.origin : "");

  return (
    <OAuthProviderForm
      providerName="GitHub"
      control={control}
      formFields={[
        {
          key: "GITHUB_APP_NAME",
          type: "text",
          label: t("integrations.admin.app_name"),
          description: t("integrations.admin.app_name_hint"),
          placeholder: "spacecraft-kapsule",
          error: Boolean(errors.GITHUB_APP_NAME),
          required: true,
        },
        {
          key: "GITHUB_APP_CLIENT_ID",
          type: "text",
          label: t("integrations.admin.client_id"),
          description: t("integrations.admin.client_id_hint"),
          // i18n-ignore: sample identifier
          placeholder: "Iv23liAbCdEfGhIjKlMn",
          error: Boolean(errors.GITHUB_APP_CLIENT_ID),
          required: true,
        },
        {
          key: "GITHUB_APP_CLIENT_SECRET",
          type: "password",
          label: t("integrations.admin.client_secret"),
          description: t("integrations.admin.client_secret_hint"),
          placeholder: "9b0050f94ec1b744e32ce79ea4ffacd40d4119cb",
          error: Boolean(errors.GITHUB_APP_CLIENT_SECRET),
          required: true,
        },
        {
          key: "GITHUB_APP_WEBHOOK_SECRET",
          type: "password",
          label: t("integrations.admin.webhook_secret"),
          description: t("integrations.admin.webhook_secret_hint"),
          placeholder: "3f9a1c0e7b52d8466a0c",
          error: Boolean(errors.GITHUB_APP_WEBHOOK_SECRET),
          required: true,
        },
      ]}
      onSave={onSave}
      serviceDetails={[
        {
          key: "callback_url",
          label: t("integrations.admin.callback_url"),
          url: `${originURL}/api/integrations/github/callback/`,
          description: t("integrations.admin.callback_url_hint"),
        },
        {
          key: "webhook_url",
          label: t("integrations.admin.webhook_url"),
          url: `${originURL}/api/integrations/github/webhook/`,
          description: t("integrations.admin.webhook_url_hint"),
        },
      ]}
      backHref={null}
    />
  );
}
