import type { BuildInfo } from 'virtual:build-info';
import { LOCALES } from '@kromatv/core';
import { useLocale, useSetLocale, useT } from '@kromatv/ui';
import {
  classes,
  Divider,
  IconButton,
  LanguagePicker,
  Row,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ClientReport, ServerReport } from '#web/features/accounts/login/build-report.component';
import { SettingsSheet } from '#web/features/accounts/login/settings-sheet.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { CapabilityChip } from '#web/shared/ui/media/capability-chip.component';

const sDefinition = styles({
  gear: { position: 'absolute', end: 16, top: 'max(1rem, env(safe-area-inset-top))', zIndex: 20 },
});

function LanguageRow() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  return (
    <Row between gap={16} py={8}>
      <Text variant="meta" color="textMuted">
        {t('account.uiLanguage')}
      </Text>
      <LanguagePicker.Root
        locales={LOCALES}
        label={t('account.uiLanguage')}
        value={locale}
        onValueChange={setLocale}
        size="sm"
      >
        <LanguagePicker.Trigger />
      </LanguagePicker.Root>
    </Row>
  );
}

function DeviceRow() {
  const t = useT();
  return (
    <>
      <Divider spacing={6} />
      <Row between gap={16} py={8}>
        <Text variant="meta" color="textMuted">
          {t('nav.thisDevice')}
        </Text>
        <CapabilityChip />
      </Row>
    </>
  );
}

function Gear({ onPress }: Readonly<{ onPress: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <div className={classes(s.gear)}>
      <IconButton
        icon="settings"
        variant="ghost"
        diameter={40}
        label={t('nav.settings')}
        onPress={onPress}
      />
    </div>
  );
}

/** The gate's corner gear: UI language (this device, applies immediately) and
 * a fuller report than the app sidebar's one-liner: client version, commit,
 * branch and build time, the server's identity, version and content counts,
 * and this device's playback capabilities, for checking a deployment before
 * anyone can sign in. */
export function SignInSettings({ info }: Readonly<{ info: BuildInfo }>) {
  const { queries } = useWebRuntime();
  const [open, setOpen] = useState(false);
  const { data: health } = useQuery({ ...queries.serverQueries.health(), enabled: open });
  return (
    <>
      <Gear onPress={() => setOpen(true)} />
      {open ? (
        <SettingsSheet onClose={() => setOpen(false)}>
          <LanguageRow />
          <ClientReport info={info} />
          <ServerReport health={health} />
          <DeviceRow />
        </SettingsSheet>
      ) : null}
    </>
  );
}
