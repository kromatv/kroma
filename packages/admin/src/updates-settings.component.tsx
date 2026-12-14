import type { UpdateStatus } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { SettingLine } from '@kromatv/module-sdk';
import {
  Badge,
  Box,
  Button,
  Icon,
  ListRow,
  Row,
  Section,
  Surface,
  Switch,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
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
