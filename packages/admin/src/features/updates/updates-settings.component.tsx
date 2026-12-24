import type { UpdateStatus } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { SettingLine } from '@kromatv/module-sdk';
import { Badge, ChoiceList, ListRow, Section, Switch, Text } from '@kromatv/ui/kit';
import { Linking } from 'react-native';

type Channel = UpdateStatus['channel'];

const DOCS = 'https://github.com/kromatv/kroma/blob/main/server/updater/README.md';
const CHANNELS = ['Stable', 'Canary'] as const;

const PLATFORM_NAMES = {
  docker: 'Docker Compose',
  synology: 'Synology DSM',
  binary: null,
  unknown: null,
};

const SETUP_HINTS = {
  docker: 'admin.updatesDockerHint',
  synology: 'admin.updatesSynologyHint',
  binary: 'admin.updatesBinaryHint',
  unknown: 'admin.updatesBinaryHint',
} as const;

interface ChannelChoice {
  current: Channel;
  disabled: boolean;
  onChannel: (channel: Channel) => void;
}

const CHANNEL_HINTS = {
  Stable: 'admin.updatesStableHint',
  Canary: 'admin.updatesCanaryHint',
} as const satisfies Record<Channel, MessageKey>;

function Channels({ current, disabled, onChannel }: Readonly<ChannelChoice>) {
  const t = useT();
  const follow = (picked: string) => {
    const next = CHANNELS.find((channel) => channel === picked);
    if (next && next !== current) {
      onChannel(next);
    }
  };
  return (
    <ChoiceList.Root label={t('admin.updateChannel')} value={current} onValueChange={follow}>
      {CHANNELS.map((channel) => (
        <ChoiceList.Item key={channel} value={channel} disabled={disabled}>
          <ChoiceList.Label>{channel}</ChoiceList.Label>
          <ChoiceList.Hint>{t(CHANNEL_HINTS[channel])}</ChoiceList.Hint>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

interface ChannelSettingsProps {
  data: UpdateStatus;
  disabled: boolean;
  onChannel: (channel: Channel) => void;
  onAuto: (auto: boolean) => void;
  onAutoInstall: (auto: boolean) => void;
  autoInstallDisabled: boolean;
}

function AutoInstall({ data, onAutoInstall, autoInstallDisabled }: Readonly<ChannelSettingsProps>) {
  const t = useT();
  const label = t('admin.updatesAutoInstall');
  const setup = data.installer?.ready ? null : (
    <Text variant="meta" color="accentText">
      {t('admin.updatesAutoInstallSetup')}
    </Text>
  );
  return (
    <SettingLine label={label} hint={t('admin.updatesAutoInstallHint')} note={setup}>
      <Switch
        label={label}
        checked={data.autoInstall}
        disabled={autoInstallDisabled}
        onCheckedChange={onAutoInstall}
      />
    </SettingLine>
  );
}

function AutoCheck({ data, disabled, onAuto }: Readonly<ChannelSettingsProps>) {
  const t = useT();
  const label = t('admin.autoUpdate');
  return (
    <SettingLine label={label} hint={t('admin.updatesAutoHint')}>
      <Switch label={label} checked={data.auto} disabled={disabled} onCheckedChange={onAuto} />
    </SettingLine>
  );
}

/** The channel the server follows, and whether it looks for and installs new
 *  builds on its own. */
export function ChannelSettings(settings: Readonly<ChannelSettingsProps>) {
  const t = useT();
  const { data, disabled } = settings;
  return (
    <Section.Root mt={32}>
      <Section.Header>
        <Section.Title>{t('admin.updateChannel')}</Section.Title>
      </Section.Header>
      <Channels current={data.channel} disabled={disabled} onChannel={settings.onChannel} />
      <ListRow.Group>
        <AutoCheck {...settings} />
        <AutoInstall {...settings} />
      </ListRow.Group>
    </Section.Root>
  );
}

type Platform = keyof typeof SETUP_HINTS;

function SetupGuide({ platform }: Readonly<{ platform: Platform }>) {
  const t = useT();
  return (
    <ListRow.Root chevron="external-link" onPress={() => void Linking.openURL(DOCS)}>
      <ListRow.Label>{t('admin.updatesSetupGuide')}</ListRow.Label>
      {platform === 'synology' ? null : <ListRow.Hint>{t('admin.updatesSetupHint')}</ListRow.Hint>}
    </ListRow.Root>
  );
}

function HostLine({ platform, ready }: Readonly<{ platform: Platform; ready: boolean }>) {
  const t = useT();
  return (
    <SettingLine
      label={PLATFORM_NAMES[platform] ?? t('admin.updatesNative')}
      hint={ready ? null : t(SETUP_HINTS[platform])}
    >
      <Badge tone={ready ? 'success' : 'neutral'}>
        {t(ready ? 'admin.updatesHostReady' : 'admin.updatesHostSetup')}
      </Badge>
    </SettingLine>
  );
}

/** How this server is installed, and whether its host can apply an update. */
export function InstallMethod({ data }: Readonly<{ data: UpdateStatus }>) {
  const t = useT();
  const platform = data.installer?.platform ?? 'unknown';
  const ready = Boolean(data.installer?.ready);
  return (
    <Section.Root mt={32} mb={24}>
      <Section.Header>
        <Section.Title>{t('admin.updatesDelivery')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        <HostLine platform={platform} ready={ready} />
        {ready ? null : <SetupGuide platform={platform} />}
      </ListRow.Group>
    </Section.Root>
  );
}
