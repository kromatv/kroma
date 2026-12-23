import { useT } from '@kromatv/module-sdk';
import { PageHeader } from '@kromatv/ui/kit';
import { useState } from 'react';
import { AddressSection } from './address-section.component';
import { useSave, useStatus } from './api.gen';
import { DirectSection } from './direct-section.component';
import { PlusPlace } from './plus-place.component';
import { TunnelSection } from './tunnel-section.component';
import { TunnelBadge, TunnelStatus } from './tunnel-status.component';
import { useRefetchEvery } from './use-refetch-every.hook';

const POLL_MS = 4000;

export default function RemotePage() {
  const t = useT();
  const view = useStatus();
  const save = useSave();
  useRefetchEvery('/remote', POLL_MS);
  const [direct, setDirect] = useState(view.direct);
  const hasTunnel = view.hasToken || view.enabled;
  const toggleDirect = (isOn: boolean) => {
    setDirect(isOn);
    void save.run({ enabled: view.enabled, url: view.url, direct: isOn });
  };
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
      <DirectSection enabled={direct} status={view.directStatus} onEnabledChange={toggleDirect} />
      <PlusPlace at="middle" />
      {hasTunnel ? <TunnelSection view={view} /> : null}
      {hasTunnel ? <TunnelStatus status={view.status} /> : null}
    </>
  );
}
