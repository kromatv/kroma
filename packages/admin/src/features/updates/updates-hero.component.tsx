import type { UpdateStatus } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Button,
  Icon,
  type IconName,
  Row,
  Surface,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { Linking } from 'react-native';
import { AdminLink } from '#admin/shared/platform/admin-platform';

const ROOMY = { pad: 32, mark: 52, icon: 26, title: 'heading' } as const;
const COMPACT = { pad: 26, mark: 40, icon: 22, title: 'h2' } as const;

function heroTitle(data: UpdateStatus): MessageKey {
  if (data.error) {
    return 'admin.updatesCheckFailed';
  }
  if (data.available) {
    return 'admin.updatesReady';
  }
  return data.checkedAt && data.latest ? 'admin.updatesCurrent' : 'admin.updatesNotChecked';
}

function heroIcon(data: UpdateStatus): IconName {
  if (data.error) {
    return 'cloud-off';
  }
  return data.available ? 'download' : 'shield-check';
}

function HeroKicker({ channel }: Readonly<{ channel: UpdateStatus['channel'] }>) {
  const t = useT();
  return (
    <Row between gap={16}>
      <Text variant="overline" color="textDim">
        {t('admin.updatesServerSoftware')}
      </Text>
      <Badge tone={channel === 'Stable' ? 'success' : 'warning'}>{channel}</Badge>
    </Row>
  );
}

function HeroHeading({ data }: Readonly<{ data: UpdateStatus }>) {
  const t = useT();
  const size = useBreakpoint() === 'base' ? COMPACT : ROOMY;
  return (
    <>
      <HeroKicker channel={data.channel} />
      <Row gap={14}>
        <Row
          center
          w={size.mark}
          h={size.mark}
          shrink={0}
          radius="lg"
          bg={data.available ? 'accentSoft' : 'success/12'}
        >
          <Icon
            name={heroIcon(data)}
            size={size.icon}
            color={data.available || data.error ? 'accentText' : 'success'}
          />
        </Row>
        <Text variant={size.title} flex>
          {t(heroTitle(data))}
        </Text>
      </Row>
    </>
  );
}

function CheckedAt({ data }: Readonly<{ data: UpdateStatus }>) {
  const t = useT();
  return (
    <Box pt={16}>
      <Text variant="meta" color="textDim">
        {data.checkedAt
          ? t('admin.updatesLastChecked', { date: new Date(data.checkedAt).toLocaleString() })
          : t('admin.updatesNotCheckedHint')}
      </Text>
      {data.error ? (
        <Text variant="meta" color="danger" mt={6}>
          {t('admin.updatesFeedError')}
        </Text>
      ) : null}
    </Box>
  );
}

/** The running build beside the newest one its channel offers, and what can be
 *  done about it. */
export function UpdateHero({
  data,
  busy,
  onInstall,
}: Readonly<{ data: UpdateStatus; busy: boolean; onInstall: () => void }>) {
  const t = useT();
  const size = useBreakpoint() === 'base' ? COMPACT : ROOMY;
  return (
    <Surface
      elevated
      pad="none"
      border={data.available ? 'accent/35' : 'border'}
      radius="xl"
      overflow="hidden"
      mt={24}
    >
      <Box p={size.pad} gap={24}>
        <HeroHeading data={data} />
        <VersionComparison data={data} />
        <Text variant="meta" color="textMuted" maxW={650}>
          {t(data.available ? 'admin.updatesReadyHint' : 'admin.updatesCurrentHint')}
        </Text>
        <UpdateActions data={data} busy={busy} onInstall={onInstall} />
        <CheckedAt data={data} />
      </Box>
    </Surface>
  );
}

interface StampProps {
  label: string;
  version: string;
  build?: number | null;
  accent?: boolean;
}

function VersionStamp({ label, version, build, accent }: Readonly<StampProps>) {
  const t = useT();
  const compact = useBreakpoint() === 'base';
  return (
    <Box gap={8} row={compact} justify="space-between" align={compact ? 'center' : 'stretch'}>
      <Box gap={4}>
        <Text variant="meta" color="textDim">
          {label}
        </Text>
        <Text variant="meta" color="textDim" font="mono">
          {build ? t('admin.updatesBuild', { build: String(build) }) : t('admin.updatesLocalBuild')}
        </Text>
      </Box>
      <Text variant={compact ? 'h2' : 'h1'} color={accent ? 'accentText' : 'text'}>
        v{version}
      </Text>
    </Box>
  );
}

interface InstallProps {
  data: UpdateStatus;
  busy: boolean;
  onInstall: () => void;
}

function InstallButton({ data, busy, onInstall }: Readonly<InstallProps>) {
  const t = useT();
  const ready = !!data.installer?.ready && !!data.latest?.build && !data.error;
  return (
    <Button
      variant="primary"
      block
      icon="download"
      label={t('admin.updatesInstall')}
      disabled={busy || !ready}
      onPress={onInstall}
    />
  );
}

function UpdateActions(install: Readonly<InstallProps>) {
  const t = useT();
  const beside = useBreakpoint() !== 'base';
  const { data } = install;
  const { latest } = data;
  return (
    <Box row={beside} wrap={beside} gap={10}>
      {data.available ? <InstallButton {...install} /> : null}
      {latest ? (
        <Button
          variant="glass"
          block
          icon="external-link"
          label={t('admin.updateNotes')}
          onPress={() => void Linking.openURL(latest.url)}
        />
      ) : null}
      <AdminLink to="/admin/backup">
        <Button variant="glass" block icon="archive" label={t('admin.updateBackup')} />
      </AdminLink>
    </Box>
  );
}

function VersionComparison({ data }: Readonly<{ data: UpdateStatus }>) {
  const t = useT();
  const narrow = useBreakpoint() === 'base';
  const { latest } = data;
  return (
    <Box row={!narrow} gap={narrow ? 16 : 36}>
      <VersionStamp label={t('admin.updatesInstalled')} version={data.version} build={data.build} />
      {latest ? (
        <>
          {narrow ? null : (
            <Box self="center">
              <Icon name="arrow-right" size={24} color="textDim" />
            </Box>
          )}
          <VersionStamp
            label={t(data.available ? 'admin.updatesAvailable' : 'admin.updatesLatest')}
            version={latest.version}
            build={latest.build}
            accent={data.available}
          />
        </>
      ) : null}
    </Box>
  );
}
