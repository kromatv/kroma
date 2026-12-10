import type { UpdateStatus } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Button,
  Icon,
  Row,
  Section,
  Surface,
  Switch,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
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

function ChannelTitle({ channel, followed }: Readonly<{ channel: Channel; followed: boolean }>) {
  const t = useT();
  return (
    <Row between gap={16}>
      <Row gap={10}>
        <Icon
          name={channel === 'Stable' ? 'shield-check' : 'flask'}
          size={20}
          color={followed ? 'accentText' : 'textDim'}
        />
        <Text variant="cardTitle">{channel}</Text>
      </Row>
      {followed ? <Badge tone="4K">{t('admin.updatesSelected')}</Badge> : null}
    </Row>
  );
}

function ChannelCard({
  channel,
  current,
  disabled,
  onChannel,
}: Readonly<ChannelChoice & { channel: Channel }>) {
  const t = useT();
  const followed = current === channel;
  return (
    <Surface elevated border={followed ? 'accent/45' : 'border'} radius="lg" pad="lg" flex gap={12}>
      <ChannelTitle channel={channel} followed={followed} />
      <Text variant="meta" color="textDim">
        {t(channel === 'Stable' ? 'admin.updatesStableHint' : 'admin.updatesCanaryHint')}
      </Text>
      <Button
        size="sm"
        variant={followed ? 'glass' : 'outline'}
        label={t(followed ? 'admin.updatesFollowing' : 'admin.updatesChoose', { channel })}
        disabled={disabled || followed}
        onPress={() => onChannel(channel)}
      />
    </Surface>
  );
}

function Channels(choice: Readonly<ChannelChoice>) {
  const narrow = useBreakpoint() === 'base';
  return (
    <Box row={!narrow} gap={12}>
      {CHANNELS.map((channel) => (
        <ChannelCard key={channel} channel={channel} {...choice} />
      ))}
    </Box>
  );
}

interface SwitchRowProps {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  border?: 'border' | 'accent/35';
  children?: ReactNode;
}

function SettingSwitch(row: Readonly<SwitchRowProps>) {
  return (
    <Surface elevated border={row.border ?? 'border'} radius="lg" pad="lg" mt={12}>
      <Row between gap={16}>
        <Box flex gap={4}>
          <Text variant="label">{row.label}</Text>
          <Text variant="meta" color="textDim">
            {row.hint}
          </Text>
          {row.children}
        </Box>
        <Switch
          label={row.label}
          checked={row.checked}
          disabled={row.disabled}
          onCheckedChange={row.onChange}
        />
      </Row>
    </Surface>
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
  return (
    <SettingSwitch
      label={t('admin.updatesAutoInstall')}
      hint={t('admin.updatesAutoInstallHint')}
      checked={data.autoInstall}
      disabled={autoInstallDisabled}
      onChange={onAutoInstall}
      border={data.autoInstall ? 'accent/35' : 'border'}
    >
      {data.installer?.ready ? null : (
        <Text variant="meta" color="accentText">
          {t('admin.updatesAutoInstallSetup')}
        </Text>
      )}
    </SettingSwitch>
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
      <SettingSwitch
        label={t('admin.autoUpdate')}
        hint={t('admin.updatesAutoHint')}
        checked={data.auto}
        disabled={disabled}
        onChange={settings.onAuto}
      />
      <AutoInstall {...settings} />
    </Section.Root>
  );
}

function HostSetup({ platform }: Readonly<{ platform: keyof typeof SETUP_HINTS }>) {
  const t = useT();
  return (
    <>
      <Text variant="meta" color="textDim">
        {t(SETUP_HINTS[platform])}
      </Text>
      {platform === 'synology' ? null : (
        <Text variant="meta" color="textMuted">
          {t('admin.updatesSetupHint')}
        </Text>
      )}
      <Row wrap gap={10}>
        <Button
          size="sm"
          variant="outline"
          icon="external-link"
          label={t('admin.updatesSetupGuide')}
          onPress={() => void Linking.openURL(DOCS)}
        />
      </Row>
    </>
  );
}

/** How this server is installed, and whether its host can apply an update. */
export function InstallMethod({ data }: Readonly<{ data: UpdateStatus }>) {
  const t = useT();
  const platform = data.installer?.platform ?? 'unknown';
  const ready = !!data.installer?.ready;
  return (
    <Section.Root mt={32} mb={24}>
      <Section.Header>
        <Section.Title>{t('admin.updatesDelivery')}</Section.Title>
      </Section.Header>
      <Surface elevated border="border" radius="lg" pad="lg" gap={16}>
        <Row wrap between gap={12}>
          <Row gap={10}>
            <Icon name="server" size={20} color="textDim" />
            <Text variant="cardTitle">{PLATFORM_NAMES[platform] ?? t('admin.updatesNative')}</Text>
          </Row>
          <Badge tone={ready ? 'success' : 'neutral'}>
            {t(ready ? 'admin.updatesHostReady' : 'admin.updatesHostSetup')}
          </Badge>
        </Row>
        {ready ? null : <HostSetup platform={platform} />}
      </Surface>
    </Section.Root>
  );
}
