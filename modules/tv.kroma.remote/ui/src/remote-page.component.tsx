import { useT } from '@kromatv/module-sdk';
import { PageHeader } from '@kromatv/ui/kit';
import { AddressSection } from './address-section.component';
import { useStatus } from './api.gen';
import { DirectSection } from './direct-section.component';
import { PlusPlace } from './plus-place.component';
import { TunnelSection } from './tunnel-section.component';
import { TunnelBadge, TunnelStatus } from './tunnel-status.component';
import { useDirectSwitch } from './use-direct-switch.hook';
import { useRefetchEvery } from './use-refetch-every.hook';

const POLL_MS = 4000;

export default function RemotePage() {
  const t = useT();
  const view = useStatus();
  const direct = useDirectSwitch(view);
  useRefetchEvery('/remote', POLL_MS);
  const hasTunnel = view.hasToken || view.enabled;
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.remoteAccess')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.remoteAccessDesc')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          {hasTunnel ? <TunnelBadge status={view.status} /> : null}
        </PageHeader.Actions>
      </PageHeader.Root>
      <PlusPlace at="top" />
      <AddressSection view={view} />
      <DirectSection {...direct} status={view.directStatus} />
      <PlusPlace at="middle" />
      {hasTunnel ? <TunnelSection view={view} /> : null}
      {hasTunnel ? <TunnelStatus status={view.status} /> : null}
    </>
  );
}
