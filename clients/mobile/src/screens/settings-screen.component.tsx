// App settings: appearance, interface language (dedicated page), the audio
// downloads keep, server identity, and what build of the app this actually is.

import { formatBuildDate, LOCALES, localeLabel } from '@kromatv/core';
import { useFormat } from '@kromatv/ui';
import {
  Box,
  Icon,
  type IconName,
  styles,
  Switch,
  Text,
  ThemeSwitch,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView } from 'react-native';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { buildInfo, commitLabel, repoLabel } from '#mobile/lib/build-info';
import { useLeftBehind } from '#mobile/lib/downloads/left-behind.hook';
import { useOnlyMyAudio } from '#mobile/lib/downloads/only-my-audio.hook';
import { useI18n, useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { useKeptArtBytes } from '#mobile/lib/offline/kept-art.hook';
import { clearPhoneArt } from '#mobile/lib/offline/phone-art';
import { useClient, useSession } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

export default function Settings() {
  const s = useStyles(sDefinition);

  const t = useT();
  const { locale } = useI18n();
  const { repository } = buildInfo;

  return (
    <Screen padded={false}>
      <PageHeader title={t('nav.settings')} />
      <ScrollView contentContainerStyle={s.body}>
        <PreferencesCard />

        <Text style={s.group}>{t('offline.downloads')}</Text>
        <Box style={s.card}>
          <OnlyMyAudioRow />
        </Box>

        <Text style={s.group}>{t('offline.storage')}</Text>
        <StorageCard />

        <Text style={s.group}>{t('nav.server')}</Text>
        <ServerCard />

        <Text style={s.group}>{t('about.title')}</Text>
        <Box style={s.card}>
          <Row label={t('about.appVersion')} value={`v${buildInfo.version}`} />
          {/* Git-derived fields are absent in a build made outside a checkout
              (a source tarball); each row hides itself when its value is empty. */}
          <Row label={t('about.commit')} value={commitLabel()} mono />
          <Row label={t('about.branch')} value={buildInfo.branch} mono />
          <Row label={t('about.buildDate')} value={formatBuildDate(buildInfo.buildDate, locale)} />
          <Row
            label={t('about.repository')}
            value={repoLabel()}
            icon="external-link"
            onPress={
              repository ? () => void Linking.openURL(repository).catch(() => undefined) : undefined
            }
          />
        </Box>
      </ScrollView>
    </Screen>
  );
}

interface RowProps {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
  icon?: IconName;
  onPress?: () => void;
}

function Row({ label, value, mono, icon, onPress }: Readonly<RowProps>) {
  const s = useStyles(sDefinition);

  // A row with no value renders nothing, which is how a git-less build hides
  // its own empty rows.
  if (!value) {
    return null;
  }
  const body: ReactNode = (
    <>
      <Text style={s.rowLabel}>{label}</Text>
      <Box style={s.rowRight}>
        <Text lines={1} style={mono ? s.rowValueMono : s.rowValue}>
          {value}
        </Text>
        {icon ? <Icon name={icon} size={16} thickness={2.2} color="textDim" /> : null}
      </Box>
    </>
  );
  if (!onPress) {
    return <Box style={s.row}>{body}</Box>;
  }
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && s.rowPressed]}>
      {body}
    </Pressable>
  );
}

function ServerCard() {
  const s = useStyles(sDefinition);
  const t = useT();
  const { serverUrl } = useSession();
  const client = useClient();
  // The server names its own version on the public health endpoint, the same
  // place the web client's sidebar reads it from.
  const health = useQuery(client.query.media.health());

  return (
    <Box style={s.card}>
      <Row label={t('nav.server')} value={serverUrl?.replace(/^https?:\/\//, '')} />
      <Row label={t('about.serverVersion')} value={health.data ? `v${health.data.version}` : '…'} />
    </Box>
  );
}

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

function AppearanceRow() {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box style={s.row}>
      <Text style={s.rowLabel}>{t('appearance.title')}</Text>
      <ThemeSwitch
        label={t('appearance.title')}
        labels={{
          system: t('appearance.system'),
          light: t('appearance.light'),
          dark: t('appearance.dark'),
        }}
      />
    </Box>
  );
}

function OnlyMyAudioRow() {
  const s = useStyles(sDefinition);
  const t = useT();
  const { onlyMine, change } = useOnlyMyAudio();
  return (
    <Box style={s.row}>
      <Box style={s.rowText}>
        <Text style={s.rowLabel}>{t('offline.onlyMyAudio')}</Text>
        <Text style={s.rowHint}>{t('offline.onlyMyAudioHint')}</Text>
      </Box>
      <Switch label={t('offline.onlyMyAudio')} checked={onlyMine} onCheckedChange={change} />
    </Box>
  );
}

function StorageCard() {
  const s = useStyles(sDefinition);
  const t = useT();
  const fmt = useFormat();
  const bytes = useKeptArtBytes();
  const confirm = () =>
    Alert.alert(t('offline.clearImages'), t('offline.clearImagesHint'), [
      { text: t('common.back'), style: 'cancel' },
      { text: t('offline.clear'), style: 'destructive', onPress: () => void clearPhoneArt() },
    ]);
  return (
    <Box style={s.card}>
      <Row
        label={t('offline.keptImages')}
        value={fmt.bytes(bytes)}
        icon="trash"
        onPress={confirm}
      />
      <LeftBehindRow />
    </Box>
  );
}

function LeftBehindRow() {
  const t = useT();
  const fmt = useFormat();
  const { user } = useSession();
  const left = useLeftBehind();
  if (user?.kids === true || left.entries.length === 0) {
    return null;
  }
  const confirm = () =>
    Alert.alert(t('offline.removeOtherAccounts'), t('offline.removeOtherAccountsHint'), [
      { text: t('common.back'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => void left.drop() },
    ]);
  return (
    <Row
      label={t('offline.otherAccounts')}
      value={fmt.bytes(left.bytes)}
      icon="trash"
      onPress={confirm}
    />
  );
}

function PreferencesCard() {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();
  const { user } = useSession();
  const { locale } = useI18n();
  const offered = LOCALES.find((l) => l.code === locale);
  return (
    <Box style={s.card}>
      <AppearanceRow />
      <Row
        label={t('account.uiLanguage')}
        value={offered ? localeLabel(t, offered) : locale}
        icon="chevron-right"
        onPress={() => router.push('/settings/language' as never)}
      />
      {user?.kids === true ? null : (
        <Row
          label={t('notifications.settings')}
          value={t('notifications.title')}
          icon="chevron-right"
          onPress={() => router.push('/settings/notifications' as never)}
        />
      )}
    </Box>
  );
}

const sDefinition = styles({
  body: { gap: spacing.sm, p: spacing.md, ...boxed(contentWidth.grouped) },
  group: {
    ...type.small,
    px: 4,
    mt: spacing.md,
    mb: 2,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  card: { px: 6, py: 4, bg: 'surface1', radius: radius.lg },
  row: {
    row: true,
    between: true,
    align: 'center',
    gap: spacing.md,
    minH: 52,
    px: spacing.sm,
    radius: radius.md,
  },
  rowPressed: { bg: 'surface2' },
  rowLabel: { ...type.body, fontWeight: '500' },
  rowText: { shrink: 1, gap: 2, py: spacing.sm },
  rowHint: { ...type.caption },
  rowRight: { row: true, align: 'center', shrink: 1, gap: 8 },
  rowValue: { ...type.caption, shrink: 1 },
  rowValueMono: { ...type.caption, shrink: 1, fontFamily: MONO },
});
