import { intlLocale } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/module-sdk';
import { Box, Button, Row, SegmentGroup, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type Every, type Plan, usePlans } from './api.gen';
import { priceIn } from './price';
import type { PlusActs } from './use-plus-acts.hook';
import { useSize } from './use-size.hook';

const MEGABIT = 1_000_000;

export function PlusPlans({ acts }: Readonly<{ acts: PlusActs }>) {
  const t = useT();
  const { plans, soldIn } = usePlans();
  const [every, setEvery] = useState<Every>('year');
  if (plans.length === 0) {
    return (
      <Text variant="meta" color="textDim">
        {t('admin.plusNoPlans')}
      </Text>
    );
  }
  return (
    <Box gap={16}>
      {plans.some(({ monthly }) => monthly) ? (
        <EveryChoice every={every} onChoose={setEvery} />
      ) : null}
      {plans.map((plan) => (
        <PlanRow key={plan.id} plan={plan} every={every} acts={acts} />
      ))}
      {soldIn.length > 0 ? (
        <Text variant="meta" color="textDim">
          {t('admin.plusSoldIn', { count: soldIn.length })}
        </Text>
      ) : null}
    </Box>
  );
}

interface EveryChoiceProps {
  every: Every;
  onChoose: (every: Every) => void;
}

function EveryChoice({ every, onChoose }: Readonly<EveryChoiceProps>) {
  const t = useT();
  return (
    <Row>
      <SegmentGroup.Root
        size="sm"
        label={t('admin.plusPayName')}
        value={every}
        onValueChange={onChoose}
      >
        <SegmentGroup.Item value="year">
          <SegmentGroup.Label>{t('admin.plusPayYearly')}</SegmentGroup.Label>
        </SegmentGroup.Item>
        <SegmentGroup.Item value="month">
          <SegmentGroup.Label>{t('admin.plusPayMonthly')}</SegmentGroup.Label>
        </SegmentGroup.Item>
      </SegmentGroup.Root>
    </Row>
  );
}

interface PlanProps {
  plan: Plan;
  /** How often the buyer pays. A plan with no price for a month is paid by the year. */
  every: Every;
  acts: PlusActs;
}

function BuyButton({ plan, every, acts }: Readonly<PlanProps>) {
  const t = useT();
  const locale = intlLocale(useLocale());
  const monthly = every === 'month' ? plan.monthly : undefined;
  const label = monthly
    ? t('admin.plusPlanPriceMonthly', { price: priceIn(locale, monthly) })
    : t('admin.plusPlanPrice', { price: priceIn(locale, plan.yearly) });
  return (
    <Button
      size="sm"
      variant="primary"
      label={plan.isAvailable ? label : t('admin.plusPlanClosed')}
      disabled={acts.busy || !plan.isAvailable}
      onPress={() => void acts.buy(plan.id, monthly ? 'month' : 'year')}
    />
  );
}

function PlanRow({ plan, every, acts }: Readonly<PlanProps>) {
  const t = useT();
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
      <BuyButton plan={plan} every={every} acts={acts} />
    </Row>
  );
}
