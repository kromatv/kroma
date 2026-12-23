import { useAdminHost, usePoll, useT } from '@kromatv/module-sdk';
import { Row } from '@kromatv/ui/kit';
import { PlusAttach, PlusDetach } from './plus-domain.component';
import { PlusName } from './plus-name.component';
import { type Reached, RelayAddress } from './relay-address.component';
import type { ChosenName } from './use-name-draft.hook';

const POLL_MS = 4000;

interface PlusAddressProps {
  name: ChosenName;
}

/** Where people reach this server through the relay, and what is missing while they cannot. */
export function PlusAddress({ name }: Readonly<PlusAddressProps>) {
  const { client } = useAdminHost();
  const { data } = usePoll(['admin', 'network', 'relay'], () => client.network.relay(), POLL_MS);
  return data && data.state !== 'off' ? <Addresses name={name} route={data} /> : null;
}

function Addresses({ name, route }: Readonly<{ name: ChosenName; route: Reached }>) {
  const t = useT();
  const { address, takesNames, domain } = route;
  return (
    <>
      <RelayAddress
        title={t('admin.plusAddress')}
        route={route}
        openHint={t('admin.plusAddressHint')}
      >
        {takesNames ? (
          <Row wrap gap={12}>
            <PlusName name={name} address={address} hasDomain={Boolean(domain)} />
            {domain === null ? <PlusAttach address={address} /> : null}
          </Row>
        ) : null}
      </RelayAddress>
      {domain ? (
        <RelayAddress
          title={t('admin.plusDomain')}
          route={routeTo(domain, route)}
          openHint={t('admin.plusDomainHint')}
        >
          <PlusDetach />
        </RelayAddress>
      ) : null}
    </>
  );
}

function routeTo(domain: NonNullable<Reached['domain']>, { state }: Reached): Reached {
  const { address, signed, why } = domain;
  if (state !== 'connected' && state !== 'unsigned') {
    return { state: 'connecting', address };
  }
  return signed ? { state: 'connected', address } : { state: 'unsigned', address, why };
}
