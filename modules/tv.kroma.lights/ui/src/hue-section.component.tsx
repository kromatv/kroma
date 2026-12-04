import { type ModuleMutation, useT } from '@kromatv/module-sdk';
import { Box, Button, Callout, Field, Icon, Row, Section, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  type Address,
  type Bridge,
  type Found,
  useBridge,
  usePair,
  useSearch,
  useUnpair,
} from './api.gen';
import { HueRules } from './hue-rules.component';
import { pairingProblem } from './pairing-problem';

type Pair = ModuleMutation<Address, Bridge>;

export function HueSection() {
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
      {bridge ? <Paired bridge={bridge} /> : <Pairing />}
    </Section.Root>
  );
}

function Paired({ bridge }: Readonly<{ bridge: Bridge }>) {
  const t = useT();
  const unpair = useUnpair();

  return (
    <>
      <Surface elevated border="border" pad="none" px={22} py={20} mb={12}>
        <Row gap={14} mb={16}>
          <Row center w={40} h={40} shrink={0} radius="md" bg="info/16">
            <Icon name="bulb" size={20} thickness={1.8} color="info" />
          </Row>
          <Text variant="cardTitle">{bridge.name}</Text>
          <Text variant="meta" color="textDim">
            {bridge.address}
          </Text>
        </Row>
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

function Pairing() {
  const t = useT();
  const pair = usePair();

  return (
    <Surface elevated border="border" pad="none" px={22} py={20}>
      <Text variant="meta" color="textDim" mb={16}>
        {t('lights.pairHint')}
      </Text>
      <BridgeSearch pair={pair} />
      <AddressForm pair={pair} />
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

function AddressForm({ pair }: Readonly<{ pair: Pair }>) {
  const t = useT();
  const [address, setAddress] = useState('');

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
        onPress={() => void pair.run({ address })}
        disabled={pair.busy || address.trim() === ''}
      />
    </>
  );
}
