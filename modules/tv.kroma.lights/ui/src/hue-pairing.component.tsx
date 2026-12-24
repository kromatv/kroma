import { type ModuleMutation, useT } from '@kromatv/module-sdk';
import {
  Box,
  Button,
  Callout,
  Field,
  Icon,
  IconWell,
  Row,
  Select,
  Surface,
  Text,
} from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import {
  type Address,
  type Bridge,
  type Found,
  type Television,
  usePair,
  useSearch,
  useTelevisions,
} from './api.gen';
import { pairingProblem } from './pairing-problem';
import { Placeholder } from './placeholder.component';

type Pair = ModuleMutation<Address, Bridge>;

const SERVER = 'server';

function useReach({ serverNetwork }: Readonly<{ serverNetwork: boolean }>) {
  const televisions = useTelevisions();
  const [picked, setPicked] = useState<string>();
  const through = picked ?? (serverNetwork ? SERVER : televisions[0]?.id);
  const television = televisions.find((one) => one.id === through);
  return { televisions, through: through ?? SERVER, television, pick: setPicked };
}

/** Pairs the account's Hue bridge through one of its televisions, on the
 * network of its home, or on this server's network for an account that
 * manages the server. */
export function HuePairing({ serverNetwork }: Readonly<{ serverNetwork: boolean }>) {
  const pair = usePair();
  const { televisions, through, television, pick } = useReach({ serverNetwork });

  if (!serverNetwork && !television) {
    return <NoTelevision />;
  }
  return (
    <Surface elevated pad="none" px={24} py={22}>
      <Box gap={20}>
        <PressTheButton television={television?.name} />
        {television ? (
          <AddressForm pair={pair} television={television.id} />
        ) : (
          <FromServer pair={pair} />
        )}
        {pair.error ? <PairingError error={pair.error} /> : null}
        <ReachPicker
          televisions={televisions}
          through={through}
          onPick={pick}
          serverNetwork={serverNetwork}
        />
      </Box>
    </Surface>
  );
}

function PressTheButton({ television }: Readonly<{ television?: string }>) {
  const t = useT();
  return (
    <Row gap={16} align="flex-start">
      <IconWell name="hand-click" tone="accent" />
      <Box flex={1} gap={4}>
        <Text variant="cardTitle">{t('lights.pressTitle')}</Text>
        <Text variant="meta" color="textMuted">
          {television ? t('lights.throughHint', { television }) : t('lights.pairHint')}
        </Text>
      </Box>
    </Row>
  );
}

function FromServer({ pair }: Readonly<{ pair: Pair }>) {
  const t = useT();
  const [typing, setTyping] = useState(false);

  return (
    <>
      <BridgeSearch pair={pair}>
        {typing ? null : (
          <Button
            label={t('lights.byAddress')}
            icon="keyboard"
            variant="ghost"
            onPress={() => setTyping(true)}
          />
        )}
      </BridgeSearch>
      {typing ? <AddressForm pair={pair} /> : null}
    </>
  );
}

function NoTelevision() {
  const t = useT();
  return (
    <Placeholder
      icon="device-tv"
      title={t('lights.noTelevisionTitle')}
      hint={t('lights.noTelevision')}
    />
  );
}

function PairingError({ error }: Readonly<{ error: string }>) {
  const t = useT();
  return (
    <Callout.Root tone="danger">
      <Callout.Title>{t(pairingProblem(error))}</Callout.Title>
    </Callout.Root>
  );
}

type Reach = Readonly<{
  televisions: readonly Television[];
  through: string;
  onPick: (through: string) => void;
  serverNetwork: boolean;
}>;

function ReachPicker(reach: Reach) {
  const t = useT();
  if (reach.televisions.length === 0) {
    return (
      <Row gap={10} align="flex-start">
        <Icon name="info-circle" size={16} color="textDim" />
        <Box flex={1}>
          <Text variant="meta" color="textDim">
            {t('lights.farHint')}
          </Text>
        </Box>
      </Row>
    );
  }
  return <ReachSelect {...reach} />;
}

function ReachSelect({ televisions, through, onPick, serverNetwork }: Reach) {
  const t = useT();
  return (
    <Field.Root label={t('lights.reachFrom')} size="sm">
      <Select.Root label={t('lights.reachFrom')} value={through} onValueChange={onPick}>
        <Select.Trigger size="sm" block />
        {serverNetwork ? <Select.Item value={SERVER} label={t('lights.fromServer')} /> : null}
        {televisions.map((one) => (
          <Select.Item
            key={one.id}
            value={one.id}
            label={t('lights.throughTelevision', { television: one.name })}
          />
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function BridgeSearch({ pair, children }: Readonly<{ pair: Pair; children: ReactNode }>) {
  const t = useT();
  const search = useSearch();
  const [found, setFound] = useState<readonly Found[]>();

  const look = async () => {
    setFound(await search.run());
  };

  return (
    <>
      <Row gap={8} align="center" wrap>
        <Button
          label={search.busy ? t('lights.searching') : t('lights.search')}
          icon="search"
          onPress={() => void look()}
          disabled={search.busy}
        />
        {children}
      </Row>
      {found ? <FoundBridges found={found} pair={pair} /> : null}
    </>
  );
}

function FoundBridges({ found, pair }: Readonly<{ found: readonly Found[]; pair: Pair }>) {
  const t = useT();
  if (found.length === 0) {
    return (
      <Text variant="meta" color="accentText">
        {t('lights.noneFound')}
      </Text>
    );
  }
  return found.map((bridge) => (
    <Surface key={bridge.id} tone="raised" pad="sm">
      <Row gap={14} align="center">
        <IconWell name="router" size="sm" />
        <Box flex={1} gap={2}>
          <Text variant="label">{t('lights.foundBridge')}</Text>
          <Text variant="meta" color="textDim">
            {bridge.address}
          </Text>
        </Box>
        <Button
          label={t('lights.connect')}
          icon="link"
          size="sm"
          onPress={() => void pair.run({ address: bridge.address })}
          disabled={pair.busy}
        />
      </Row>
    </Surface>
  ));
}

function AddressForm({ pair, television }: Readonly<{ pair: Pair; television?: string }>) {
  const t = useT();
  const [address, setAddress] = useState('');
  const asked: Address = television ? { address, television } : { address };

  return (
    <Box gap={8}>
      <Row gap={12} align="flex-end" wrap>
        <Box flex={1} minW={220}>
          <Field.Root label={t('lights.bridgeAddress')} value={address} onValueChange={setAddress}>
            <Field.Input />
          </Field.Root>
        </Box>
        <Button
          label={pair.busy ? t('lights.pairing') : t('lights.connect')}
          icon="link"
          onPress={() => void pair.run(asked)}
          disabled={pair.busy || address.trim() === ''}
        />
      </Row>
      <Text variant="meta" color="textDim">
        {t('lights.bridgeAddressHint')}
      </Text>
    </Box>
  );
}
