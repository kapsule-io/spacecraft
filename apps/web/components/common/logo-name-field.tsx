/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { FC } from "react";
import { useState } from "react";
// plane imports
import { InputField } from "@makeplane/propel/components/input-field";
import { EmojiPicker, Logo } from "@plane/blocks/emoji-icon-picker";
import type { ISvgIcons } from "@plane/blocks/icons";
import type { TLogoProps } from "@plane/types";

type Props = {
  /** Shown until a logo is picked. */
  DefaultIcon: FC<ISvgIcons>;
  error?: string;
  logoProps: TLogoProps | undefined;
  name: string | undefined;
  onLogoChange: (logoProps: TLogoProps) => void;
  onNameChange: (name: string) => void;
  placeholder: string;
  tabIndex?: number;
};

/** The logo picker and name input at the top of a creation dialog. */
export function LogoNameField(props: Props) {
  const { DefaultIcon, error, logoProps, name, onLogoChange, onNameChange, placeholder, tabIndex } = props;
  // states
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="flex h-9 w-full items-start gap-2">
      <EmojiPicker
        isOpen={isOpen}
        handleToggle={(val: boolean) => setIsOpen(val)}
        className="flex-shrink0 flex items-center justify-center"
        buttonClassName="flex items-center justify-center bg-layer-2 hover:bg-layer-2-hover rounded-md"
        label={
          <span className="grid h-9 w-9 place-items-center rounded-md">
            <>
              {logoProps?.in_use ? (
                <Logo logo={logoProps} size={18} type="lucide" />
              ) : (
                <DefaultIcon className="h-4 w-4 text-tertiary" />
              )}
            </>
          </span>
        }
        onChange={(val: any) => {
          let logoValue = {};

          if (val?.type === "emoji")
            logoValue = {
              value: val.value,
              url: undefined,
            };
          else if (val?.type === "icon") logoValue = val.value;

          onLogoChange({
            in_use: val?.type,
            [val?.type]: logoValue,
          });
          setIsOpen(false);
        }}
        defaultIconColor={logoProps?.in_use && logoProps?.in_use === "icon" ? logoProps?.icon?.color : undefined}
        defaultOpen={logoProps?.in_use && logoProps?.in_use === "emoji" ? "emoji" : "icon"}
      />
      <div className="flew-grow w-full space-y-1">
        <InputField
          id="name"
          type="text"
          size="xl"
          orientation="vertical"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={placeholder}
          error={error}
          tabIndex={tabIndex}
          required
          // the title is the dialog's only field; focus it on open as the legacy form did
          // oxlint-disable-next-line jsx_a11y/no-autofocus
          autoFocus
        />
      </div>
    </div>
  );
}
