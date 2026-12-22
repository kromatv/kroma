import { Denied, SettingsView, useCap, useT } from '@kromatv/module-sdk';
import { Box, PageHeader } from '@kromatv/ui/kit';
import { VpnBandwidthSection } from './bandwidth-panel.component';
import { VpnCard } from './vpn-card.component';

/** The VPN page: the tunnel, what moved through it, and the network-wide
 *  settings (kill switch, indexers through the tunnel). */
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
