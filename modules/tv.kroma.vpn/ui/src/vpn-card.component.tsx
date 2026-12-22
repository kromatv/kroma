import { ModuleFailed, ModuleLoading, usePoll, useT } from '@kromatv/module-sdk';
import { Badge, Box, Button, Icon, Row, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useVpnApi } from './api.hook';
import { RouterTunnels } from './router-tunnels.component';
import { SavedSwitcher } from './saved-switcher.component';
import type { VpnAdminView } from './schemas';
import { SealOutcome } from './seal-outcome.component';
import { tunnelMode, tunnelState } from './tunnel-state';
import { useSealCheck } from './use-seal-check.hook';
import { VpnConfigDialog } from './vpn-config-dialog.component';

const POLL_MS = 30000;

const ICON = {
  off: { name: 'shield', color: 'text/50' },
  up: { name: 'shield-check', color: 'success' },
  down: { name: 'shield-x', color: 'accent' },
} as const;

/** The WireGuard tunnel of this server: what carries it, whether it holds, and
 *  the configs it can switch to. */
export function VpnCard() {
  const vpn = useVpnApi();
  const { data, failed, reload } = usePoll(['admin', 'vpn'], () => vpn.status(), POLL_MS);
  if (!data) {
    return failed ? <ModuleFailed retry={reload} /> : <ModuleLoading panels={1} />;
  }
  return <Tunnel state={data} reload={() => void reload()} />;
}

function Tunnel({ state, reload }: Readonly<{ state: VpnAdminView; reload: () => void }>) {
  const t = useT();
  const { shown, result, error, busy, run, hide } = useSealCheck();
  const refresh = () => {
    reload();
    hide();
  };
  return (
    <Surface elevated border="border" pad="none" p={18} mb={20}>
      <Row wrap between gap={12}>
        <CardTitle state={state} />
        <Row gap={8}>
          {state.wgConfigured ? (
            <Button
              variant="glass"
              size="sm"
              label={t('vpn.test')}
              onPress={() => void run()}
              loading={busy}
            />
          ) : null}
          <ConfigureButton state={state} onSaved={refresh} />
        </Row>
      </Row>
      <SavedSwitcher saved={state.saved} onSwitched={refresh} />
      <RouterTunnels saved={state.saved} slots={state.routerSlots} onChanged={reload} />
      {shown ? <SealOutcome result={result} error={error} /> : null}
    </Surface>
  );
}

function CardTitle({ state }: Readonly<{ state: VpnAdminView }>) {
  const t = useT();
  return (
    <Row shrink={1} minW={0} gap={12}>
      <Row center w={40} h={40} shrink={0} radius="lg" border="borderStrong" bg="surface2">
        <Icon {...ICON[tunnelState(state)]} size={18} thickness={1.8} />
      </Row>
      <Box shrink={1} minW={0}>
        <Row gap={8}>
          <Text variant="cardTitle" lines={1} shrink={1} minW={0}>
            {t('vpn.title')}
          </Text>
          {state.wgConfigured ? (
            <Badge tone={state.bridgeRunning ? 'success' : 'danger'}>
              {t(state.bridgeRunning ? 'vpn.bridgeUp' : 'vpn.bridgeDown')}
            </Badge>
          ) : null}
        </Row>
        <Text variant="meta" color="textDim" mt={2}>
          {tunnelMode(state, t)}
        </Text>
      </Box>
    </Row>
  );
}

function ConfigureButton({
  state,
  onSaved,
}: Readonly<{ state: VpnAdminView; onSaved: () => void }>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="primary"
        size="sm"
        label={t(state.wgConfigured ? 'vpn.reconfigure' : 'vpn.configure')}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <VpnConfigDialog
          provider={state.provider}
          configured={state.wgConfigured}
          onClose={() => setOpen(false)}
          onSaved={onSaved}
        />
      ) : null}
    </>
  );
}
