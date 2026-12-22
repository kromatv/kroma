import { intlLocale } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/module-sdk';
import { Box, Button, Row, Text } from '@kromatv/ui/kit';
import { type Plan, usePlans } from './api.gen';
import { priceIn } from './price';
import type { PlusActs } from './use-plus-acts.hook';
import { useSize } from './use-size.hook';

const MEGABIT = 1_000_000;

export function PlusPlans({ acts }: Readonly<{ acts: PlusActs }>) {
  const t = useT();
  const { plans, soldIn } = usePlans();
  if (plans.length === 0) {
    return (
      <Text variant="meta" color="textDim">
        {t('admin.plusNoPlans')}
      </Text>
    );
  }
  return (
    <Box gap={16}>
      {plans.map((plan) => (
        <PlanRow key={plan.id} plan={plan} acts={acts} />
      ))}
      {soldIn.length > 0 ? (
        <Text variant="meta" color="textDim">
          {t('admin.plusSoldIn', { count: soldIn.length })}
        </Text>
      ) : null}
    </Box>
  );
}

function PlanRow({ plan, acts }: Readonly<{ plan: Plan; acts: PlusActs }>) {
  const t = useT();
  const locale = useLocale();
  const size = useSize();
  const speed = plan.bps / MEGABIT;
  return (
    <Row between gap={16}>
      <Box shrink={1} minW={0}>
        <Text variant="cardTitle">
          {t('admin.plusPlanSize', { size: size(plan.monthlyBytes) })}
        </Text>
        <Text variant="meta" color="textDim" mt={2}>
          {t('admin.plusPlanSpeed', { speed })}
        </Text>
      </Box>
      <Button
        size="sm"
        variant="primary"
        label={t('admin.plusPlanPrice', { price: priceIn(intlLocale(locale), plan.yearly) })}
        disabled={acts.busy}
        onPress={() => void acts.buy(plan.id)}
      />
    </Row>
  );
}
