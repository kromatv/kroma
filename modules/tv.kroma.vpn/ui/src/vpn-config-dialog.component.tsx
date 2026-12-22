import { useT } from '@kromatv/module-sdk';
import { Button, Dialog, Row, SegmentGroup, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useVpnApi } from './api.hook';
import { MetaLine } from './meta-line.component';
import { MullvadPanel } from './mullvad-panel.component';
import { PastePanel } from './paste-panel.component';
import { ProtonPanel } from './proton-panel.component';
import type { VpnProvider } from './schemas';
import { useVpnAction } from './use-vpn-action.hook';

const CHOICES = [
  ['mullvad', 'vpn.providerMullvad'],
  ['proton', 'vpn.providerProton'],
  ['other', 'vpn.providerOther'],
] as const;

type Choice = (typeof CHOICES)[number][0];

interface VpnConfigDialogProps {
  provider: VpnProvider | null;
  configured: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** Connect the tunnel: Mullvad by itself, Proton by the file its generator
 * hands out, any other provider by pasting its WireGuard config. */
export function VpnConfigDialog(props: Readonly<VpnConfigDialogProps>) {
  const { provider, configured, onClose, onSaved } = props;
  const t = useT();
  const unset = configured ? 'other' : 'mullvad';
  const [choice, setChoice] = useState<Choice>(provider?.kind ?? unset);
  const done = () => {
    onSaved();
    onClose();
  };
  return (
    <Dialog.Root open title={t('vpn.modalTitle')} onClose={onClose} width="md">
      <SegmentGroup.Root<Choice>
        value={choice}
        onValueChange={setChoice}
        label={t('vpn.providerChoice')}
        size="sm"
        stretch
      >
        {CHOICES.map(([value, label]) => (
          <SegmentGroup.Item key={value} value={value}>
            <SegmentGroup.Label>{t(label)}</SegmentGroup.Label>
          </SegmentGroup.Item>
        ))}
      </SegmentGroup.Root>
      <Provider {...props} choice={choice} done={done} />
    </Dialog.Root>
  );
}

function Provider({
  choice,
  provider,
  configured,
  done,
}: Readonly<VpnConfigDialogProps & { choice: Choice; done: () => void }>) {
  const vpn = useVpnApi();
  const { busy, error, act } = useVpnAction(done);
  const mullvad = provider?.kind === 'mullvad' ? provider : null;
  const save = (wgConfig: string) => act(() => vpn.save({ wgConfig, localPort: null }));
  const remove = () => (mullvad ? act(() => vpn.mullvadDisconnect()) : save(''));
  return (
    <>
      {choice === 'mullvad' ? (
        <MullvadPanel held={mullvad} onConnected={done} onRouted={done} />
      ) : null}
      {choice === 'proton' ? (
        <ProtonPanel busy={busy} onSave={(configs) => void act(() => vpn.keepConfigs(configs))} />
      ) : null}
      {choice === 'other' ? (
        <PastePanel busy={busy} onSave={(config) => void save(config)} />
      ) : null}
      <MetaLine color="dangerHover" text={error} />
      {configured ? <RemoveConfig busy={busy} onRemove={() => void remove()} /> : null}
    </>
  );
}

function RemoveConfig({ busy, onRemove }: Readonly<{ busy: boolean; onRemove: () => void }>) {
  const t = useT();
  return (
    <Row between align="center" gap={12}>
      <Text variant="meta" color="textDim" shrink={1}>
        {t('vpn.configKept')}
      </Text>
      <Button
        variant="dangerGhost"
        size="sm"
        label={t('vpn.removeConfig')}
        onPress={onRemove}
        disabled={busy}
      />
    </Row>
  );
}
