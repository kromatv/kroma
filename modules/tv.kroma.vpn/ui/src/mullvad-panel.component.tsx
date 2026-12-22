import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, Row, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ConnectButton } from './connect-button.component';
import { MetaLine } from './meta-line.component';
import { MullvadPlacePicker } from './mullvad-place-picker.component';
import { MullvadRefusalNote } from './mullvad-refusal-note.component';
import { MullvadRouterButton } from './mullvad-router.component';
import type { MullvadConnectBody, MullvadPlaceBody, VpnProvider } from './schemas';
import { useMullvadConnect } from './use-mullvad-connect.hook';

const ACCOUNT_DIGITS = 16;

const NOWHERE = { country: '', city: null };

type Held = Extract<VpnProvider, { kind: 'mullvad' }>;

function isReady({ country, accountNumber }: MullvadConnectBody): boolean {
  return country !== '' && (accountNumber === null || accountNumber.length >= ACCOUNT_DIGITS);
}

/** Connect through Mullvad: the account number once, then a country and an
 * optional city. `held` is the Mullvad place this server already uses, if any;
 * once there is one, the picked place can also go in the router beside it. */
export function MullvadPanel({
  held,
  onConnected,
  onRouted,
}: Readonly<{ held: Held | null; onConnected: () => void; onRouted: () => void }>) {
  const t = useT();
  const [typed, setTyped] = useState(held ? null : '');
  const { country, city } = held ?? NOWHERE;
  const [place, setPlace] = useState<MullvadPlaceBody>({ country, city, ownedOnly: false });
  const body = { ...place, accountNumber: typed?.replaceAll(/\D/g, '') ?? null };
  const { busy, error, refusal, connect, freeSlot } = useMullvadConnect(body, onConnected);

  return (
    <Box gap={16}>
      <MetaLine text={t('vpn.mullvadIntro')} />
      <Account typed={typed} onType={setTyped} held={held} />
      <MullvadPlacePicker place={place} onChange={setPlace} />
      {refusal ? <MullvadRefusalNote refusal={refusal} busy={busy} onFree={freeSlot} /> : null}
      <MetaLine color="dangerHover" text={error} />
      <ConnectButton
        label={t(held ? 'vpn.mullvadSwitch' : 'vpn.mullvadConnect')}
        busy={busy}
        ready={isReady(body)}
        onPress={connect}
      />
      {typed === null ? <MullvadRouterButton place={place} onRouted={onRouted} /> : null}
    </Box>
  );
}

function Account({
  typed,
  onType,
  held,
}: Readonly<{ typed: string | null; onType: (next: string) => void; held: Held | null }>) {
  const t = useT();
  if (typed === null) {
    return (
      <Row between align="center" gap={12}>
        <Text variant="meta" color="textMuted">
          {t('vpn.mullvadDevice', { name: held?.deviceName ?? '' })}
        </Text>
        <Button
          variant="ghost"
          size="sm"
          label={t('vpn.mullvadOtherAccount')}
          onPress={() => onType('')}
        />
      </Row>
    );
  }
  return (
    <Field.Root label={t('vpn.mullvadAccount')} value={typed} onValueChange={onType}>
      <Field.Input type="password" autoComplete="off" placeholder="1234 5678 9012 3456" />
      <Field.Hint>{t('vpn.mullvadAccountHint')}</Field.Hint>
    </Field.Root>
  );
}
