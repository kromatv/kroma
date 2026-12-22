import { useT } from '@kromatv/module-sdk';
import { Box, Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ConnectButton } from './connect-button.component';
import { MetaLine } from './meta-line.component';
import { readWireGuard } from './wireguard-file';

const MONO = { fontFamily: 'monospace', fontSize: 13 } as const;
const EXAMPLE =
  '[Interface]\nPrivateKey = ...\nAddress = 10.2.0.2/32\n\n[Peer]\nPublicKey = ...\nEndpoint = ...:51820\nAllowedIPs = 0.0.0.0/0';

/** Connect through any provider, by pasting its WireGuard config. */
export function PastePanel({
  busy,
  onSave,
}: Readonly<{ busy: boolean; onSave: (config: string) => void }>) {
  const t = useT();
  const [config, setConfig] = useState('');
  const { valid } = readWireGuard(config);
  return (
    <Box gap={12}>
      <MetaLine text={t('vpn.modalHelp')} />
      <Field.Root
        label={t('vpn.modalTitle')}
        hideLabel
        value={config}
        onValueChange={setConfig}
        error={config.trim() && !valid ? t('vpn.invalidConfig') : undefined}
      >
        <Field.Textarea rows={9} placeholder={EXAMPLE} textStyle={MONO} />
      </Field.Root>
      <ConnectButton
        label={t('vpn.connect')}
        busy={busy}
        ready={valid}
        onPress={() => onSave(config.trim())}
      />
    </Box>
  );
}
