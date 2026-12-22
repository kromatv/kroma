import { useT } from '@kromatv/ui';
import { GuidedFlow, Skeleton } from '@kromatv/ui/kit';
import { offers } from '#web/features/setup/module-offers';
import { ChoiceSummary } from '#web/features/setup/modules/choice-summary.component';
import { OfferList } from '#web/features/setup/modules/offer-list.component';
import { useOffers } from '#web/features/setup/modules/use-offers.hook';
import { StepHeader } from '#web/features/setup/step-header.component';
import { ListSkeleton } from '#web/shared/ui';

function OffersLoading() {
  return (
    <ListSkeleton count={4} height={112}>
      <Skeleton w={160} h={12} radius="sm" />
    </ListSkeleton>
  );
}

/** What else the server can do. Each module is offered in its own words, with
 * its size and what installs with it. A module the server holds is selected,
 * and no other is. A choice is only a choice: the owner changes it until they
 * leave the setup, which is when it is applied. */
export function ModulesStep({
  onBack,
  onContinue,
}: Readonly<{ onBack: () => void; onContinue: () => void }>) {
  const t = useT();
  const { data, isPending } = useOffers();
  const all = data ? offers(data) : [];
  return (
    <>
      <StepHeader title={t('setup.modulesTitle')} subtitle={t('setup.modulesSub')} />
      <GuidedFlow.Panel>{isPending ? <OffersLoading /> : <OfferList all={all} />}</GuidedFlow.Panel>
      <GuidedFlow.Footer>
        <GuidedFlow.Hint>
          <ChoiceSummary all={all} />
        </GuidedFlow.Hint>
        <GuidedFlow.Previous onPress={onBack} />
        <GuidedFlow.Actions>
          <GuidedFlow.Next onPress={onContinue} />
        </GuidedFlow.Actions>
      </GuidedFlow.Footer>
    </>
  );
}
