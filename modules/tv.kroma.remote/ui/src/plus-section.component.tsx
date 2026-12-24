import { useAdminHost, useT } from '@kromatv/module-sdk';
import { Section, Surface, Text } from '@kromatv/ui/kit';
import { type ReactNode, useEffect, useState } from 'react';
import { type PlusView, usePlus, useStatus } from './api.gen';
import { dropHandedKey, handedKey } from './handed-key';
import { PlusAddress } from './plus-address.component';
import { PlusDirect } from './plus-direct.component';
import { PlusLicenceActions } from './plus-licence-actions.component';
import { PlusLicence } from './plus-licence.component';
import { PlusOffer } from './plus-offer.component';
import { PlusRelayPlace } from './plus-relay-place.component';
import { PlusReady } from './plus-ready.component';
import { PlusTold } from './plus-told.component';
import { type PlusActs, usePlusActs } from './use-plus-acts.hook';
import { useRefetchEvery } from './use-refetch-every.hook';

const POLL_MS = 5000;

/** The licence that takes this server through KROMA's own relay. A shell that
 *  cannot open a shop shows the licence there is, and nothing without one. */
export function PlusSection() {
  const t = useT();
  const { openShop } = useAdminHost();
  const view = usePlus();
  useRefetchEvery('/plus', POLL_MS);
  if (!view.isSupported || !(view.licence || openShop)) {
    return null;
  }
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>KROMA+</Section.Title>
      </Section.Header>
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {t('admin.plusHint')}
      </Text>
      <Surface elevated border="border" pad="none" px={22} py={20} gap={20}>
        <PlusHeld view={view} />
        {openShop ? <PlusDesk view={view} /> : null}
      </Surface>
    </Section.Root>
  );
}

function PlusHeld({ view: { licence, problem, isUnpaid } }: Readonly<{ view: PlusView }>) {
  return licence ? (
    <>
      <PlusLicence licence={licence} isStale={Boolean(problem)} isUnpaid={isUnpaid} />
      <PlusAddress name={licence.name} />
      <PlusRelayPlace place={licence.place} />
    </>
  ) : null;
}

function PlusDesk({ view: { licence, isBuying } }: Readonly<{ view: PlusView }>) {
  const t = useT();
  const { direct: isDirect } = useStatus();
  const [isDirectWanted, setIsDirectWanted] = useState(true);
  const acts = usePlusActs({ direct: isDirectWanted && !isBuying });
  const { handed, isRunning, isSpare } = useHandedKey(licence);
  return (
    <>
      <PlusTold
        told={isSpare ? { key: null, problem: t('admin.plusAlreadyLicensed') } : acts.told}
      />
      {licence ? <PlusLicenceActions licence={licence} acts={acts} /> : null}
      {isRunning ? null : (
        <PlusEntry handed={handed} isBuying={isBuying} acts={acts}>
          {isDirect || isBuying ? null : (
            <PlusDirect isWanted={isDirectWanted} onWant={setIsDirectWanted} />
          )}
        </PlusEntry>
      )}
    </>
  );
}

function useHandedKey(licence: PlusView['licence']) {
  const isRunning = Boolean(licence && licence.standing.state !== 'ended');
  const [handed] = useState(handedKey);
  const [isSpare] = useState(isRunning && handed !== null);
  useEffect(() => {
    if (isRunning) {
      dropHandedKey();
    }
  }, [isRunning]);
  return { handed, isRunning, isSpare };
}

interface PlusEntryProps {
  handed: string | null;
  isBuying: boolean;
  acts: PlusActs;
  children: ReactNode;
}

function PlusEntry({ handed, isBuying, acts, children }: Readonly<PlusEntryProps>) {
  return handed ? (
    <PlusReady licenceKey={handed} acts={acts}>
      {children}
    </PlusReady>
  ) : (
    <PlusOffer isBuying={isBuying} acts={acts}>
      {children}
    </PlusOffer>
  );
}
