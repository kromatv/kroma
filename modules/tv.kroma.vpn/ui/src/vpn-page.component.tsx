// The VPN module page (`/admin/m/vpn`): the managed WireGuard bridge state, the
// provider dialog (Mullvad, Proton or a pasted config) and a live seal test, plus the network-wide toggles
// (kill switch, route indexers through the tunnel) from the settings view. VPN
// routing is WireGuard-only (any provider). Default export so the module runtime
// can React.lazy it into its own chunk.

import {
  Denied,
  ModuleFailed,
  ModuleLoading,
  SettingsView,
  useCap,
  usePoll,
  useT,
} from '@kromatv/module-sdk';
import {
  Badge,
  Box,
  Button,
  type ColorValue,
  Divider,
  Icon,
  PageHeader,
  Row,
  Surface,
  Text,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { useTest, type VpnTestResult } from './api.gen';
import { useVpnApi } from './api.hook';
import { VpnBandwidthSection } from './bandwidth-panel.component';
import type { VpnAdminView } from './schemas';
import { RouterTunnels } from './router-tunnels.component';
import { SavedSwitcher } from './saved-switcher.component';
import { VpnConfigDialog } from './vpn-config-dialog.component';

// The VPN is global to several flows (torrent downloads and, optionally, indexer
// searches), so it lives on its own page: the WireGuard config card + the
// network-wide toggles (kill switch, route indexers through the tunnel).
export default function VpnPage() {
  const t = useT();
  if (!useCap('settings.manage')) {
    return <Denied />;
  }
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.vpnTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.vpnSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <Box mt={24}>
        <VpnCard />
      </Box>
      <VpnBandwidthSection />
      <SettingsView view="vpn" titleKey="admin.vpnTitle" subtitleKey="admin.vpnSub" embedded />
    </>
  );
}

export function VpnCard() {
  const vpn = useVpnApi();
  const { data, failed, reload } = usePoll(['admin', 'vpn'], () => vpn.status(), 30000);

  // Before the first answer, `wgConfigured: false` would paint the whole
  // not-configured card - a claim about the server we cannot make yet.
  if (!data) {
    return failed ? <ModuleFailed retry={reload} /> : <ModuleLoading panels={1} />;
  }
  return <VpnCardBody state={data} reload={reload} />;
}

type SealCheck = ReturnType<typeof useSealCheck>;

function useSealCheck() {
  const seal = useTest();
  const [sealed, setSealed] = useState<VpnTestResult | undefined>();
  const [shown, setShown] = useState(false);
  const run = async () => {
    setSealed(undefined);
    setShown(true);
    setSealed(await seal.run());
  };
  return { seal, sealed, shown, run, hide: () => setShown(false) };
}

function VpnCardBody({
  state,
  reload,
}: Readonly<{ state: VpnAdminView; reload: () => Promise<void> }>) {
  const check = useSealCheck();
  const refreshed = () => {
    void reload();
    check.hide();
  };

  return (
    <Surface elevated border="border" pad="none" p={18} mb={20}>
      <Row wrap between gap={12}>
        <CardTitle state={state} />
        <CardActions state={state} check={check} onSaved={refreshed} />
      </Row>
      <SavedSwitcher saved={state.saved} onSwitched={refreshed} />
      <RouterTunnels
        saved={state.saved}
        slots={state.routerSlots}
        onChanged={() => void reload()}
      />
      {check.shown ? <SealOutcome result={check.sealed} error={check.seal.error} /> : null}
    </Surface>
  );
}

function CardTitle({ state }: Readonly<{ state: VpnAdminView }>) {
  const t = useT();
  const configured = state.wgConfigured;
  return (
    <Row shrink={1} minW={0} gap={12}>
      <Row center w={40} h={40} shrink={0} radius="lg" border="borderStrong" bg="surface2">
        <StatusIcon configured={configured} connected={state.status?.connected ?? false} />
      </Row>
      <Box shrink={1} minW={0}>
        <Row gap={8}>
          <Text variant="cardTitle" lines={1} shrink={1} minW={0}>
            {t('vpn.title')}
          </Text>
          {configured ? <BridgePill running={state.bridgeRunning} /> : null}
        </Row>
        <Text variant="meta" color="textDim" mt={2}>
          <ModeLine state={state} />
        </Text>
      </Box>
    </Row>
  );
}

function CardActions({
  state,
  check,
  onSaved,
}: Readonly<{ state: VpnAdminView; check: SealCheck; onSaved: () => void }>) {
  const t = useT();
  const [configuring, setConfiguring] = useState(false);
  const configured = state.wgConfigured;
  return (
    <Row gap={8}>
      {configured ? <SealTestButton check={check} /> : null}
      <Button
        variant="primary"
        size="sm"
        label={t(configured ? 'vpn.reconfigure' : 'vpn.configure')}
        onPress={() => setConfiguring(true)}
      />
      {configuring ? (
        <VpnConfigDialog
          provider={state.provider}
          configured={configured}
          onClose={() => setConfiguring(false)}
          onSaved={onSaved}
        />
      ) : null}
    </Row>
  );
}

function SealTestButton({ check }: Readonly<{ check: SealCheck }>) {
  const t = useT();
  return (
    <Button
      variant="glass"
      size="sm"
      label={t('vpn.test')}
      onPress={() => void check.run()}
      loading={check.seal.busy}
    />
  );
}

function SealOutcome({
  result,
  error,
}: Readonly<{ result: VpnTestResult | undefined; error: string | null }>) {
  if (!error && !result) {
    return null;
  }
  return (
    <Box mt={12}>
      <Divider color="tint/6" />
      <Box pt={12}>
        <TestResultLine result={result} error={error} />
      </Box>
    </Box>
  );
}

function StatusIcon({
  configured,
  connected,
}: Readonly<{ configured: boolean; connected: boolean }>) {
  const paint = statusColor({ configured, connected });
  if (!configured) {
    return <Icon name="shield" size={18} thickness={1.8} color={paint} />;
  }
  if (connected) {
    return <Icon name="shield-check" size={18} thickness={1.8} color={paint} />;
  }
  return <Icon name="shield-x" size={18} thickness={1.8} color={paint} />;
}

function statusColor({
  configured,
  connected,
}: Readonly<{ configured: boolean; connected: boolean }>): ColorValue {
  if (!configured) {
    return 'text/50';
  }
  return connected ? 'success' : 'accent';
}

function BridgePill({ running }: Readonly<{ running: boolean }>) {
  const t = useT();
  return (
    <Badge tone={running ? 'success' : 'danger'}>
      {running ? t('vpn.bridgeUp') : t('vpn.bridgeDown')}
    </Badge>
  );
}

function TestResultLine({
  result,
  error,
}: Readonly<{ result: VpnTestResult | undefined; error: string | null }>) {
  const t = useT();
  if (error) {
    return (
      <Text variant="meta" color="dangerHover">
        {error}
      </Text>
    );
  }
  if (result?.sealed) {
    return (
      <Text variant="meta" color="success">
        {t('vpn.sealed', { ip: result.proxiedIp ?? '?' })}
        {result.directIp ? ` · ${t('vpn.directIp', { ip: result.directIp })}` : ''}
      </Text>
    );
  }
  return (
    <Text variant="meta" color="accent">
      {result?.error ?? t('vpn.notSealed')}
    </Text>
  );
}

function ModeLine({ state }: Readonly<{ state: VpnAdminView }>) {
  const t = useT();
  const provider = state.provider;
  if (!state.wgConfigured) {
    return <>{t('vpn.modeOff')}</>;
  }
  if (provider?.kind === 'mullvad') {
    const place = provider.cityName
      ? `${provider.countryName}, ${provider.cityName}`
      : provider.countryName;
    return <>{t('vpn.modeMullvad', { place, server: provider.hostname })}</>;
  }
  if (provider?.kind === 'proton') {
    return provider.server ? (
      <>{t('vpn.modeProton', { server: provider.server })}</>
    ) : (
      <>{t('vpn.modeProtonUnnamed')}</>
    );
  }
  return <>{t('vpn.modeWireguard', { port: String(state.localPort) })}</>;
}
