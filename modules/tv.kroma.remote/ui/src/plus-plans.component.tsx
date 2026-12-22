import { countryName } from '@kromatv/core';
import { intlLocale } from '@kromatv/i18n';
import { useFormat, useLocale, useT } from '@kromatv/module-sdk';
import { Box, Button, Row, Text } from '@kromatv/ui/kit';
import { type Plan, usePlans } from './api.gen';
import { priceIn } from './price';
import type { PlusActs } from './use-plus-acts.hook';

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
      {soldIn.length > 0 ? <SoldIn codes={soldIn} /> : null}
    </Box>
  );
}

function SoldIn({ codes }: Readonly<{ codes: readonly string[] }>) {
  const t = useT();
  const locale = useLocale();
  const countries = codes.map((code) => countryName(code, locale)).join(', ');
  return (
    <Text variant="meta" color="textDim">
      {t('admin.plusSoldIn', { countries })}
    </Text>
  );
}

function PlanRow({ plan, acts }: Readonly<{ plan: Plan; acts: PlusActs }>) {
  const t = useT();
  const locale = useLocale();
  const { bytes } = useFormat();
  const size = bytes(plan.monthlyBytes ?? 0);
  const speed = (plan.bps ?? 0) / MEGABIT;
  return (
    <Row between gap={16}>
      <Box shrink={1} minW={0}>
        <Text variant="cardTitle">
          {t('admin.plusPlanAccounts', { count: plan.accounts ?? 0 })}
        </Text>
        <Text variant="meta" color="textDim" mt={2}>
          {t('admin.plusPlanTraffic', { size, speed })}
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
