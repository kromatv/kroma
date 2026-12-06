import { useT } from '@kromatv/module-sdk';
import { Button, Field, Icon, PageHeader, Row, Section, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type Delivery, type Placed, useList, usePlace, useRehearse } from './api.gen';
import { HueSection } from './hue-section.component';

export default function LightsPage() {
  const t = useT();

  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('lights.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('lights.subtitle')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <Rehearsal />
      <Televisions />
      <HueSection />
    </>
  );
}

function Televisions() {
  const t = useT();
  const devices = useList();

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('lights.devices')}</Section.Title>
      </Section.Header>
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {t('lights.devicesHint')}
      </Text>
      {devices.length === 0 ? (
        <Surface elevated border="border" pad="none" px={22} py={20}>
          <Text variant="meta" color="textDim">
            {t('lights.noDevices')}
          </Text>
        </Surface>
      ) : (
        devices.map((device) => <DeviceCard key={device.id} device={device} />)
      )}
    </Section.Root>
  );
}

function Rehearsal() {
  const t = useT();
  const rehearse = useRehearse();
  const [deliveries, setDeliveries] = useState<readonly Delivery[]>();

  const send = async () => {
    setDeliveries(await rehearse.run());
  };

  return (
    <Surface elevated border="border" pad="none" px={22} py={20} mt={24}>
      <Text variant="meta" color="textDim" mb={16}>
        {t('lights.where')}
      </Text>
      <Button
        label={rehearse.busy ? t('lights.rehearsing') : t('lights.rehearse')}
        icon="send"
        variant="glass"
        size="sm"
        onPress={() => void send()}
        disabled={rehearse.busy}
      />
      {deliveries ? <Deliveries deliveries={deliveries} /> : null}
    </Surface>
  );
}

function destinationName(t: ReturnType<typeof useT>, to: string): string {
  if (to === 'home-assistant') {
    return t('lights.homeAssistant');
  }
  if (to === 'mqtt') {
    return t('lights.mqtt');
  }
  return t('lights.webhook');
}

function Deliveries({ deliveries }: Readonly<{ deliveries: readonly Delivery[] }>) {
  const t = useT();
  if (deliveries.length === 0) {
    return (
      <Text variant="meta" color="warning" mt={12}>
        {t('lights.noDestination')}
      </Text>
    );
  }
  return deliveries.map((delivery) => {
    const to = destinationName(t, delivery.to);
    return (
      <Text
        key={delivery.to}
        variant="meta"
        color={delivery.delivered ? 'success' : 'danger'}
        mt={12}
      >
        {delivery.delivered ? t('lights.delivered', { to }) : t('lights.undelivered', { to })}
      </Text>
    );
  });
}

function DeviceCard({ device }: Readonly<{ device: Placed }>) {
  const t = useT();
  const place = usePlace();
  const [room, setRoom] = useState(device.room ?? '');
  const unchanged = room.trim() === (device.room ?? '');

  return (
    <Surface elevated border="border" pad="none" px={22} py={20} mb={12}>
      <Row gap={14} mb={16}>
        <Row center w={40} h={40} shrink={0} radius="md" bg="info/16">
          <Icon name="device-tv" size={20} thickness={1.8} color="info" />
        </Row>
        <Text variant="cardTitle">{device.name}</Text>
      </Row>
      <Field.Root label={t('lights.room')} value={room} onValueChange={setRoom} mb={12}>
        <Field.Input placeholder={t('lights.roomPlaceholder')} />
      </Field.Root>
      <Button
        label={t('lights.save')}
        icon="device-floppy"
        variant="glass"
        size="sm"
        onPress={() => void place.run({ id: device.id, room })}
        disabled={place.busy || unchanged}
      />
    </Surface>
  );
}
