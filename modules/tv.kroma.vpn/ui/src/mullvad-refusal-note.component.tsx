import { useT } from '@kromatv/module-sdk';
import { Button, Callout, Row, Text } from '@kromatv/ui/kit';
import { REFUSAL_KEY } from './mullvad-refusal';
import type { MullvadRefusal } from './schemas';

/** Why Mullvad did not connect, and the devices to remove when every slot of
 *  the account is taken. */
export function MullvadRefusalNote({
  refusal,
  onFree,
  busy,
}: Readonly<{ refusal: MullvadRefusal; onFree: (deviceId: string) => void; busy: boolean }>) {
  const t = useT();
  return (
    <Callout.Root tone="danger">
      <Callout.Title>{t(REFUSAL_KEY[refusal.code])}</Callout.Title>
      {refusal.devices?.map((device) => (
        <Row key={device.id} between align="center" gap={12} mt={8}>
          <Text variant="meta">{device.name}</Text>
          <Button
            variant="dangerGhost"
            size="sm"
            label={t('vpn.mullvadRemoveDevice')}
            onPress={() => onFree(device.id)}
            disabled={busy}
          />
        </Row>
      ))}
    </Callout.Root>
  );
}
