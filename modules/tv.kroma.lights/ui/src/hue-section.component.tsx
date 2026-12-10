import { useT } from '@kromatv/module-sdk';
import { Badge, Box, Button, IconWell, Row, Surface, Text, useConfirm } from '@kromatv/ui/kit';
import { type Bridge, useUnpair } from './api.gen';
import { HuePairing } from './hue-pairing.component';

/** The account's Hue bridge once paired, else the way to pair it. */
export function HueSection({
  bridge,
  serverNetwork,
}: Readonly<{ bridge: Bridge | null; serverNetwork: boolean }>) {
  if (bridge === null) {
    return <HuePairing serverNetwork={serverNetwork} />;
  }
  return <Paired bridge={bridge} />;
}

function Paired({ bridge }: Readonly<{ bridge: Bridge }>) {
  const t = useT();
  const television = bridge.televisionName ?? bridge.television;
  const where = television
    ? t('lights.pairedThrough', { address: bridge.address, television })
    : bridge.address;

  return (
    <Surface elevated pad="none" px={20} py={18}>
      <Row gap={16} align="center" wrap>
        <IconWell name="router" tone="success" />
        <Box flex={1} gap={4} minW={180}>
          <Row gap={10} align="center" wrap>
            <Text variant="cardTitle">{bridge.name}</Text>
            <Badge tone="success" icon="check">
              {t('lights.connected')}
            </Badge>
          </Row>
          <Text variant="meta" color="textDim">
            {where}
          </Text>
        </Box>
        <Unpair />
      </Row>
    </Surface>
  );
}

function Unpair() {
  const t = useT();
  const unpair = useUnpair();
  const confirm = useConfirm();

  const ask = async () => {
    const yes = await confirm({
      title: t('lights.unpairTitle'),
      message: t('lights.unpairHint'),
      confirmLabel: t('lights.unpair'),
      cancelLabel: t('lights.cancel'),
      destructive: true,
    });
    if (yes) {
      await unpair.run();
    }
  };

  return (
    <Button
      label={t('lights.unpair')}
      icon="unlink"
      variant="ghost"
      size="sm"
      onPress={() => void ask()}
      disabled={unpair.busy}
    />
  );
}
