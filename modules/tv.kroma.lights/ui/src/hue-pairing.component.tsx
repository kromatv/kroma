import { type ModuleMutation, useT } from '@kromatv/module-sdk';
import { Box, Button, Callout, Field, Select, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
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

type Pair = ModuleMutation<Address, Bridge>;

const SERVER = 'server';

/** Pairs a Hue bridge, on this server's network or through a television on the
 * network of its home. */
export function HuePairing() {
  const t = useT();
  const pair = usePair();
  const televisions = useTelevisions();
  const [through, setThrough] = useState(SERVER);
  const television = televisions.find((one) => one.id === through);

  return (
    <Surface elevated border="border" pad="none" px={22} py={20}>
      <Text variant="meta" color="textDim" mb={16}>
        {television
          ? t('lights.throughHint', { television: television.name })
          : t('lights.pairHint')}
      </Text>
      <ReachPicker televisions={televisions} through={through} onPick={setThrough} />
      {television ? null : <BridgeSearch pair={pair} />}
      <AddressForm pair={pair} television={television?.id} />
      {pair.error ? (
        <Box mt={12}>
          <Callout.Root tone="danger">
            <Callout.Title>{t(pairingProblem(pair.error))}</Callout.Title>
          </Callout.Root>
        </Box>
      ) : null}
    </Surface>
  );
}

type Reach = Readonly<{
  televisions: readonly Television[];
  through: string;
  onPick: (through: string) => void;
}>;

function ReachPicker(reach: Reach) {
  const t = useT();
  if (reach.televisions.length === 0) {
    return (
      <Text variant="meta" color="textDim" mb={16}>
        {t('lights.farHint')}
      </Text>
    );
  }
  return <ReachSelect {...reach} />;
}

function ReachSelect({ televisions, through, onPick }: Reach) {
  const t = useT();
  return (
    <Field.Root label={t('lights.reachFrom')} size="sm" mb={16}>
      <Select.Root label={t('lights.reachFrom')} value={through} onValueChange={onPick}>
        <Select.Trigger size="sm" block />
        <Select.Item value={SERVER} label={t('lights.fromServer')} />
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

function BridgeSearch({ pair }: Readonly<{ pair: Pair }>) {
  const t = useT();
  const search = useSearch();
  const [found, setFound] = useState<readonly Found[]>();

  const look = async () => {
    setFound(await search.run());
  };

  return (
    <>
      <Button
        label={search.busy ? t('lights.searching') : t('lights.search')}
        icon="search"
        variant="glass"
        size="sm"
        onPress={() => void look()}
        disabled={search.busy}
      />
      {found ? <FoundBridges found={found} pair={pair} /> : null}
    </>
  );
}

function FoundBridges({ found, pair }: Readonly<{ found: readonly Found[]; pair: Pair }>) {
  const t = useT();
  if (found.length === 0) {
    return (
      <Text variant="meta" color="warning" mt={12}>
        {t('lights.noneFound')}
      </Text>
    );
  }
  return found.map((bridge) => (
    <Box key={bridge.id} mt={12}>
      <Button
        label={t('lights.pairAt', { address: bridge.address })}
        icon="link"
        variant="glass"
        size="sm"
        onPress={() => void pair.run({ address: bridge.address })}
        disabled={pair.busy}
      />
    </Box>
  ));
}

function AddressForm({ pair, television }: Readonly<{ pair: Pair; television?: string }>) {
  const t = useT();
  const [address, setAddress] = useState('');
  const asked: Address = television ? { address, television } : { address };

  return (
    <>
      <Field.Root
        label={t('lights.bridgeAddress')}
        value={address}
        onValueChange={setAddress}
        mt={16}
        mb={12}
      >
        <Field.Input />
      </Field.Root>
      <Button
        label={pair.busy ? t('lights.pairing') : t('lights.pair')}
        icon="link"
        variant="glass"
        size="sm"
        onPress={() => void pair.run(asked)}
        disabled={pair.busy || address.trim() === ''}
      />
    </>
  );
}
