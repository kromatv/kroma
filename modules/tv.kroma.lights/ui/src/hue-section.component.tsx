import { useT } from '@kromatv/module-sdk';
import { Button, Icon, Row, Section, Surface, Text } from '@kromatv/ui/kit';
import { type Bridge, useBridge, useUnpair } from './api.gen';
import { HuePairing } from './hue-pairing.component';
import { HueRules } from './hue-rules.component';

export function HueSection({ serverNetwork }: Readonly<{ serverNetwork: boolean }>) {
  const t = useT();
  const bridge = useBridge();

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('lights.hue')}</Section.Title>
      </Section.Header>
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {t('lights.hueHint')}
      </Text>
      {bridge ? <Paired bridge={bridge} /> : <HuePairing serverNetwork={serverNetwork} />}
    </Section.Root>
  );
}

function Paired({ bridge }: Readonly<{ bridge: Bridge }>) {
  const t = useT();
  const unpair = useUnpair();

  return (
    <>
      <Surface elevated border="border" pad="none" px={22} py={20} mb={12}>
        <BridgeName bridge={bridge} />
        <Button
          label={t('lights.unpair')}
          icon="unlink"
          variant="glass"
          size="sm"
          onPress={() => void unpair.run()}
          disabled={unpair.busy}
        />
      </Surface>
      <HueRules />
    </>
  );
}

function BridgeName({ bridge }: Readonly<{ bridge: Bridge }>) {
  const t = useT();

  return (
    <>
      <Row gap={14} mb={16}>
        <Row center w={40} h={40} shrink={0} radius="md" bg="info/16">
          <Icon name="bulb" size={20} thickness={1.8} color="info" />
        </Row>
        <Text variant="cardTitle">{bridge.name}</Text>
        <Text variant="meta" color="textDim">
          {bridge.address}
        </Text>
      </Row>
      {bridge.television ? (
        <Text variant="meta" color="textDim" mt={-8} mb={16}>
          {t('lights.pairedThrough', {
            television: bridge.televisionName ?? bridge.television,
          })}
        </Text>
      ) : null}
    </>
  );
}
