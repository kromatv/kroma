import { useAdminHost, useT } from '@kromatv/module-sdk';
import { Section, Surface, Text } from '@kromatv/ui/kit';
import { type PlusView, usePlus } from './api.gen';
import { PlusLicenceActions } from './plus-licence-actions.component';
import { PlusLicence } from './plus-licence.component';
import { PlusOffer } from './plus-offer.component';
import { PlusTold } from './plus-told.component';
import { usePlusActs } from './use-plus-acts.hook';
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
        {view.licence ? (
          <PlusLicence
            licence={view.licence}
            isStale={Boolean(view.problem)}
            isUnpaid={view.isUnpaid}
          />
        ) : null}
        {openShop ? <PlusDesk view={view} /> : null}
      </Surface>
    </Section.Root>
  );
}

function PlusDesk({ view: { licence, isBuying } }: Readonly<{ view: PlusView }>) {
  const acts = usePlusActs();
  const isRunning = licence && licence.standing.state !== 'ended';
  return (
    <>
      <PlusTold told={acts.told} />
      {licence ? <PlusLicenceActions licence={licence} acts={acts} /> : null}
      {isRunning ? null : <PlusOffer isBuying={isBuying} acts={acts} />}
    </>
  );
}
