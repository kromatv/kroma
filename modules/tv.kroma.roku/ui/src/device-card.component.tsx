import { useT } from '@kromatv/module-sdk';
import { Box, Button, Icon, Row, Text } from '@kromatv/ui/kit';
import { type Device, useInstall, useLaunch } from './api.gen';
import { Card } from './card.component';
import { InstallChip } from './install-chip.component';
import { Refusal } from './refusal.component';

interface DeviceCardProps {
  device: Device;
  hasPassword: boolean;
}

export function DeviceCard({ device, hasPassword }: Readonly<DeviceCardProps>) {
  const t = useT();
  return (
    <Card mb={12}>
      <Row between gap={16}>
        <DeviceName device={device} />
        <InstallChip device={device} />
      </Row>
      <InstallFailure install={device.install} />
      {hasPassword ? null : (
        <Text variant="meta" color="textDim" mt={8}>
          {t('roku.needPassword')}
        </Text>
      )}
      <DeviceActions device={device} hasPassword={hasPassword} />
    </Card>
  );
}

function DeviceName({ device }: Readonly<{ device: Device }>) {
  return (
    <Row shrink={1} minW={0} gap={14}>
      <Row center w={40} h={40} shrink={0} radius="md" bg="info/16">
        <Icon name="device-tv" size={20} thickness={1.8} color="info" />
      </Row>
      <Box shrink={1} minW={0}>
        <Text variant="cardTitle">{device.name || device.model}</Text>
        <Text variant="meta" color="textDim" mt={2}>
          {device.model} · {device.ip} · {device.softwareVersion}
        </Text>
      </Box>
    </Row>
  );
}

function InstallFailure({ install }: Readonly<{ install: Device['install'] }>) {
  const t = useT();
  if (install.status !== 'failed') {
    return null;
  }
  return (
    <Text variant="meta" color="danger" mt={8}>
      {install.message === 'password' ? t('roku.failedPassword') : install.message}
    </Text>
  );
}

function DeviceActions({ device, hasPassword }: Readonly<DeviceCardProps>) {
  const t = useT();
  const install = useInstall();
  const launch = useLaunch();
  const { serial } = device;
  const busy = install.busy || launch.busy;
  return (
    <Row wrap gap={12} mt={16}>
      <Button
        label={busy ? t('roku.installing') : t('roku.install')}
        icon="download"
        variant="primary"
        size="sm"
        onPress={() => void install.run({ serial })}
        disabled={busy || !hasPassword || !device.developerEnabled}
      />
      {device.install.status === 'installed' ? (
        <Button
          label={t('roku.launch')}
          icon="player-play"
          variant="glass"
          size="sm"
          onPress={() => void launch.run({ serial })}
          disabled={busy}
        />
      ) : null}
      <Refusal reason={install.error ?? launch.error} />
    </Row>
  );
}
