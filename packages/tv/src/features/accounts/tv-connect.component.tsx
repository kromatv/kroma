import { useT } from '@kromatv/ui';
import { Box, Field, useFocusNav } from '@kromatv/ui/kit';
import { useConnection } from '#tv/shared/providers/connection';
import { useEnv } from '#tv/shared/providers/env';
import { useNav } from '#tv/shared/navigation/router';
import { AuthScreen, GATE_MARK, KromaMark, UrlKeyboard } from '#tv/shared/ui';
import { addressReach } from './connect/address-reach';
import { ReachBadge } from './connect/reach-badge.component';
import { useAddServer } from './connect/use-add-server.hook';
import { useAddressProbe } from './connect/use-address-probe.hook';
import { useServerAddress } from './connect/use-server-address.hook';
import { GateTitle } from './gate-title.component';

/** Adds a server by its address, typed on an on-screen keyboard (route `connect`). */
export function TvConnect() {
  const nav = useNav();
  const t = useT();
  const { discovered } = useConnection();
  useFocusNav({ onBack: nav.back, resetKey: discovered.length });

  return (
    <AuthScreen>
      <Box mb={24}>
        <KromaMark size={GATE_MARK} />
      </Box>
      <Box w="100%" maxW={720}>
        <GateTitle title={t('connect.addServerTitle')} lead={t('connect.addServerSub')} mb={24} />
        <AddressForm discovered={discovered} />
      </Box>
    </AuthScreen>
  );
}

function AddressForm({ discovered }: Readonly<{ discovered: readonly string[] }>) {
  const t = useT();
  const { value, setValue } = useServerAddress(discovered);
  const probe = useAddressProbe(value);
  const typing = { value, onValueChange: setValue, onSubmit: useAddServer(value, probe) };
  return (
    <>
      <AddressField {...typing} />
      {value.trim() ? <ReachBadge reach={addressReach(probe.reading)} /> : null}
      <UrlKeyboard {...typing} submitLabel={t('connect.connect')} />
    </>
  );
}

interface AddressFieldProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: () => Promise<void>;
}

function AddressField({ value, onValueChange, onSubmit }: Readonly<AddressFieldProps>) {
  const t = useT();
  const { physicalKeyboard } = useEnv();
  return (
    <Field.Root
      label={t('connect.addServerTitle')}
      hideLabel
      value={value}
      onValueChange={onValueChange}
      mb={20}
    >
      <Field.Input
        icon="world-search"
        placeholder={t('connect.serverPlaceholder')}
        keyboardType="url"
        physicalKeyboard={physicalKeyboard}
        onSubmit={onSubmit}
      />
    </Field.Root>
  );
}
