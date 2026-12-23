import { useT } from '@kromatv/module-sdk';
import { Section, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { RokuView } from './api.gen';
import { Card } from './card.component';
import { DeviceCard } from './device-card.component';

interface BoxesProps {
  view: RokuView;
  /** The card that adds a box by hand, above the list. */
  children: ReactNode;
}

export function Boxes({ view, children }: Readonly<BoxesProps>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('roku.devices')}</Section.Title>
      </Section.Header>
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {t('roku.devModeHint')}
      </Text>
      {children}
      {view.devices.length === 0 ? (
        <Card>
          <Text variant="meta" color="textDim">
            {t('roku.noDevices')}
          </Text>
        </Card>
      ) : null}
      {view.devices.map((device) => (
        <DeviceCard key={device.serial} device={device} hasPassword={view.hasPassword} />
      ))}
      <Text variant="meta" color="textDim" mt={16}>
        {t('roku.pairHint')}
      </Text>
    </Section.Root>
  );
}
