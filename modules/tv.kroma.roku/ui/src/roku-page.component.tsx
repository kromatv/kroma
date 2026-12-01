import { useT } from '@kromatv/module-sdk';
import {
  Badge,
  Box,
  Button,
  Field,
  Icon,
  PageHeader,
  Row,
  Section,
  Surface,
  Text,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  type Device,
  useAdd,
  useInstall,
  useLaunch,
  useSavePassword,
  useScan,
  useStatus,
} from './api.gen';

export default function RokuPage() {
  const t = useT();
  const view = useStatus();
  const scan = useScan();
  const add = useAdd();
  const savePassword = useSavePassword();
  const [password, setPassword] = useState('');
  const [saved, setSaved] = useState(false);
  const [address, setAddress] = useState('');

  const save = async () => {
    setSaved(false);
    if (await savePassword.run({ password })) {
      setPassword('');
      setSaved(true);
    }
  };
  const addByHand = async () => {
    if (await add.run({ ip: address })) {
      setAddress('');
    }
  };
  const busy = scan.busy || add.busy;

  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('roku.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('roku.subtitle')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <Button
            label={busy ? t('roku.scanning') : t('roku.scan')}
            icon="refresh"
            variant="primary"
            size="sm"
            onPress={() => void scan.run()}
            disabled={busy}
          />
        </PageHeader.Actions>
      </PageHeader.Root>

      <Surface elevated border="border" pad="none" px={22} py={20} mt={24}>
        <Text variant="meta" color="textDim" mb={16}>
          {view.serverUrl ? t('roku.serverUrl', { url: view.serverUrl }) : t('roku.noLanAddress')}
        </Text>
        <Field.Root label={t('roku.password')} value={password} onValueChange={setPassword} mb={12}>
          <Field.Input
            type="password"
            placeholder={view.hasPassword ? t('roku.passwordKeep') : 'rokudev'}
          />
          <Field.Hint>{t('roku.passwordHint')}</Field.Hint>
        </Field.Root>
        <Row wrap gap={12}>
          <Button
            label={t('roku.save')}
            icon="device-floppy"
            variant="glass"
            size="sm"
            onPress={() => void save()}
            disabled={password.trim() === ''}
          />
          {saved ? (
            <Text variant="meta" color="success">
              {t('roku.saved')}
            </Text>
          ) : null}
        </Row>
      </Surface>

      <Section.Root mt={28}>
        <Section.Header>
          <Section.Title>{t('roku.devices')}</Section.Title>
        </Section.Header>
        <Text variant="meta" color="textDim" mt={-8} mb={16}>
          {t('roku.devModeHint')}
        </Text>
        <Surface elevated border="border" pad="none" px={22} py={20} mb={12}>
          <Field.Root label={t('roku.address')} value={address} onValueChange={setAddress} mb={12}>
            <Field.Input placeholder={t('roku.addressPlaceholder')} />
            <Field.Hint>{t('roku.addressHint')}</Field.Hint>
          </Field.Root>
          <Row wrap gap={12}>
            <Button
              label={t('roku.add')}
              icon="plus"
              variant="glass"
              size="sm"
              onPress={() => void addByHand()}
              disabled={busy || address.trim() === ''}
            />
            {add.error ? (
              <Text variant="meta" color="danger">
                {t('roku.addFailed')}
              </Text>
            ) : null}
          </Row>
        </Surface>
        {view.devices.length === 0 ? (
          <Surface elevated border="border" pad="none" px={22} py={20}>
            <Text variant="meta" color="textDim">
              {t('roku.noDevices')}
            </Text>
          </Surface>
        ) : (
          view.devices.map((device) => (
            <DeviceCard key={device.serial} device={device} hasPassword={view.hasPassword} />
          ))
        )}
        <Text variant="meta" color="textDim" mt={16}>
          {t('roku.pairHint')}
        </Text>
      </Section.Root>
    </>
  );
}

interface DeviceCardProps {
  device: Device;
  hasPassword: boolean;
}

function DeviceCard({ device, hasPassword }: Readonly<DeviceCardProps>) {
  const t = useT();
  const install = useInstall();
  const launch = useLaunch();
  const busy = install.busy || launch.busy;
  const installed = device.install.status === 'installed';
  return (
    <Surface elevated border="border" pad="none" px={22} py={20} mb={12}>
      <Row between gap={16}>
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
        <InstallChip device={device} />
      </Row>
      {device.install.status === 'failed' ? (
        <Text variant="meta" color="danger" mt={8}>
          {device.install.message === 'password'
            ? t('roku.failedPassword')
            : device.install.message}
        </Text>
      ) : null}
      {!hasPassword ? (
        <Text variant="meta" color="textDim" mt={8}>
          {t('roku.needPassword')}
        </Text>
      ) : null}
      <Row wrap gap={12} mt={16}>
        <Button
          label={busy ? t('roku.installing') : t('roku.install')}
          icon="download"
          variant="primary"
          size="sm"
          onPress={() => void install.run({ serial: device.serial })}
          disabled={busy || !hasPassword || !device.developerEnabled}
        />
        {installed ? (
          <Button
            label={t('roku.launch')}
            icon="player-play"
            variant="glass"
            size="sm"
            onPress={() => void launch.run({ serial: device.serial })}
            disabled={busy}
          />
        ) : null}
      </Row>
    </Surface>
  );
}

function InstallChip({ device }: Readonly<{ device: Device }>) {
  const t = useT();
  if (!device.developerEnabled) {
    return <Badge tone="warning">{t('roku.devModeOff')}</Badge>;
  }
  switch (device.install.status) {
    case 'installed':
      return <Badge tone="success">{t('roku.installed')}</Badge>;
    case 'installing':
      return <Badge tone="warning">{t('roku.installing')}</Badge>;
    case 'failed':
      return <Badge tone="danger">{t('roku.failed')}</Badge>;
    default:
      return <Badge tone="neutral">{t('roku.devMode')}</Badge>;
  }
}
