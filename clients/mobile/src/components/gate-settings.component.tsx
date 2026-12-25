// Before anyone signs in: who cannot read the gate cannot get to the account's own language.

import { LOCALES } from '@kromatv/core';
import { IconButton, LanguagePicker } from '@kromatv/ui/kit';
import { useState } from 'react';
import { osLanguageTags, useI18n, useT } from '#mobile/lib/i18n';

export function GateSettings() {
  const t = useT();
  const { locale, choose } = useI18n();
  const [open, setOpen] = useState(false);
  const [device] = useState(osLanguageTags);

  return (
    <LanguagePicker.Root
      locales={LOCALES}
      label={t('account.uiLanguage')}
      value={locale}
      onValueChange={choose}
      open={open}
      onOpenChange={setOpen}
      preferred={device}
    >
      <IconButton
        icon="settings"
        diameter={44}
        variant="scrim"
        focusFill
        ring={false}
        hitSlop={8}
        label={t('nav.settings')}
        onPress={() => setOpen(true)}
      />
    </LanguagePicker.Root>
  );
}
