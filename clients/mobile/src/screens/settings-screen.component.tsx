import { ClipModeSelect, SettingsSection } from '@kromatv/app';
import { canChangeAppIcon } from '@kromatv/app-icons';
import { commitLabel, localeLabel, LOCALES, repoLabel } from '@kromatv/core';
import { SettingLine } from '@kromatv/module-sdk';
import { useFormat, usePreviewClips } from '@kromatv/ui';
import { type IconName, ListRow, Select, styles, Switch, ThemeSwitch } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Alert, Linking, ScrollView } from 'react-native';
import { AheadLine } from '#mobile/components/downloads/ahead-line.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { TimeFormatLine } from '#mobile/components/settings/time-format-line.component';
import { ValueRow } from '#mobile/components/settings/value-row.component';
import { Screen } from '#mobile/components/ui';
import { buildInfo } from '#mobile/lib/build-info';
import { SENDS_CRASHES } from '#mobile/lib/crash/crash-log';
import { useDeviceSwitch } from '#mobile/lib/device-switch.hook';
import { useLeftBehind } from '#mobile/lib/downloads/left-behind.hook';
import { useOnlyMyAudio } from '#mobile/lib/downloads/only-my-audio.hook';
import { ASKS_SIZE } from '#mobile/lib/downloads/smaller/size-asked';
import { useI18n, useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { useKeptArtBytes } from '#mobile/lib/offline/kept-art.hook';
import { clearPhoneArt } from '#mobile/lib/offline/phone-art';
import { useClient, useSession } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';
import { useUnderBar } from '#mobile/lib/bar-room.hook';

/** The app's settings: how it looks and speaks, what downloads keep, the
 *  server it is signed in to, and which build of the app this is. */
export default function Settings() {
  const t = useT();

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={t('nav.settings')} />
      <ScrollView {...useUnderBar()} contentContainerStyle={s.body}>
        <Preferences />
        <SettingsSection title={t('offline.downloads')}>
          <ListRow.Group>
            <AheadLine />
            <OnlyMyAudioLine />
            <AsksSizeLine />
          </ListRow.Group>
        </SettingsSection>
        <SettingsSection title={t('offline.storage')}>
          <Storage />
        </SettingsSection>
        <SettingsSection title={t('nav.server')}>
          <Server />
        </SettingsSection>
        <SettingsSection title={t('about.title')}>
          <About />
        </SettingsSection>
      </ScrollView>
    </Screen>
  );
}

function AppearanceLine() {
  const t = useT();
  return (
    <SettingLine label={t('appearance.title')}>
      <ThemeSwitch
        label={t('appearance.title')}
        labels={{
          system: t('appearance.system'),
          light: t('appearance.light'),
          dark: t('appearance.dark'),
        }}
      />
    </SettingLine>
  );
}

function PreviewClipsLine() {
  const t = useT();
  const { offered } = usePreviewClips();
  return offered ? (
    <SettingLine label={t('settings.previewClips')} hint={t('settings.previewClipsDesc')}>
      <ClipModeSelect>
        <Select.Trigger variant="plain" size="sm" />
      </ClipModeSelect>
    </SettingLine>
  ) : null;
}

function Preferences() {
  const t = useT();
  const router = useRouter();
  const { user } = useSession();
  const { locale } = useI18n();
  const offered = LOCALES.find((one) => one.code === locale);
  return (
    <ListRow.Group>
      <AppearanceLine />
      {canChangeAppIcon ? (
        <ListRow.Root onPress={() => router.push('/settings/app-icon')}>
          <ListRow.Label>{t('appIcon.title')}</ListRow.Label>
        </ListRow.Root>
      ) : null}
      <PreviewClipsLine />
      <ValueRow
        label={t('account.uiLanguage')}
        value={offered ? localeLabel(t, offered) : locale}
        onPress={() => router.push('/settings/language')}
      />
      <TimeFormatLine />
      {user?.kids === true ? null : (
        <ListRow.Root onPress={() => router.push('/settings/notifications')}>
          <ListRow.Label>{t('notifications.settings')}</ListRow.Label>
        </ListRow.Root>
      )}
    </ListRow.Group>
  );
}

function OnlyMyAudioLine() {
  const t = useT();
  const { onlyMine, change } = useOnlyMyAudio();
  const label = t('offline.onlyMyAudio');
  return (
    <SettingLine label={label} hint={t('offline.onlyMyAudioHint')}>
      <Switch label={label} checked={onlyMine} onCheckedChange={change} />
    </SettingLine>
  );
}

function AsksSizeLine() {
  const t = useT();
  const { isOn, change } = useDeviceSwitch(ASKS_SIZE);
  const label = t('offline.asksVersion');
  return (
    <SettingLine label={label} hint={t('offline.asksVersionHint')}>
      <Switch label={label} checked={isOn} onCheckedChange={change} />
    </SettingLine>
  );
}

function useAsked() {
  const t = useT();
  return (words: { title: string; body: string; confirm: string }, act: () => Promise<unknown>) =>
    Alert.alert(words.title, words.body, [
      { text: t('common.back'), style: 'cancel' },
      { text: words.confirm, style: 'destructive', onPress: () => void act() },
    ]);
}

function Storage() {
  const t = useT();
  const fmt = useFormat();
  const ask = useAsked();
  const { user } = useSession();
  const left = useLeftBehind();
  const clearing = {
    title: t('offline.clearImages'),
    body: t('offline.clearImagesHint'),
    confirm: t('offline.clear'),
  };
  const removing = {
    title: t('offline.removeOtherAccounts'),
    body: t('offline.removeOtherAccountsHint'),
    confirm: t('common.delete'),
  };
  return (
    <ListRow.Group>
      <ValueRow
        label={t('offline.keptImages')}
        value={fmt.bytes(useKeptArtBytes())}
        chevron="trash"
        onPress={() => ask(clearing, clearPhoneArt)}
      />
      {user?.kids === true || left.entries.length === 0 ? null : (
        <ValueRow
          label={t('offline.otherAccounts')}
          value={fmt.bytes(left.bytes)}
          chevron="trash"
          onPress={() => ask(removing, left.drop)}
        />
      )}
    </ListRow.Group>
  );
}

function CrashReportsLine() {
  const label = useT()('settings.crashReporting');
  const { isOn, change } = useDeviceSwitch(SENDS_CRASHES);
  return (
    <SettingLine label={label}>
      <Switch label={label} checked={isOn} onCheckedChange={change} />
    </SettingLine>
  );
}

function Server() {
  const t = useT();
  const { serverUrl } = useSession();
  const health = useQuery(useClient().query.media.health());

  return (
    <ListRow.Group>
      {serverUrl ? (
        <ValueRow label={t('nav.server')} value={serverUrl.replace(/^https?:\/\//, '')} />
      ) : null}
      <ValueRow
        label={t('about.serverVersion')}
        value={health.data ? `v${health.data.version}` : '…'}
      />
      <CrashReportsLine />
    </ListRow.Group>
  );
}

interface Fact {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
  chevron?: IconName;
  onPress?: () => void;
}

const visit = (url: string) => () => void Linking.openURL(url).catch(() => undefined);

function useBuildFacts(): Fact[] {
  const t = useT();
  const format = useFormat();
  const { version, branch, buildDate, repository } = buildInfo;
  return [
    { label: t('about.appVersion'), value: `v${version}` },
    { label: t('about.commit'), value: commitLabel(buildInfo), mono: true },
    { label: t('about.branch'), value: branch, mono: true },
    { label: t('about.buildDate'), value: format.stamp(buildDate) },
    {
      label: t('about.repository'),
      value: repoLabel(repository),
      ...(repository ? { chevron: 'external-link', onPress: visit(repository) } : {}),
    },
  ];
}

function About() {
  const known = useBuildFacts().flatMap(({ value, ...fact }) =>
    value ? [{ ...fact, value }] : [],
  );
  return (
    <ListRow.Group>
      {known.map((fact) => (
        <ValueRow key={fact.label} {...fact} />
      ))}
    </ListRow.Group>
  );
}

const s = styles({
  body: { gap: spacing.lg, p: spacing.md, ...boxed(contentWidth.grouped) },
});
