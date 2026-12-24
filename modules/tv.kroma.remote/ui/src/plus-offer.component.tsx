import { useT } from '@kromatv/module-sdk';
import { Box, Button, Callout, Field, Row, Spinner, Text } from '@kromatv/ui/kit';
import { type ReactNode, Suspense, useState } from 'react';
import { PlusPlans } from './plus-plans.component';
import type { PlusActs } from './use-plus-acts.hook';

interface PlusOfferProps {
  isBuying: boolean;
  acts: PlusActs;
  /** What to choose before the licence is used. */
  children: ReactNode;
}

export function PlusOffer({ isBuying, acts, children }: Readonly<PlusOfferProps>) {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Box gap={20}>
      <Text variant="body" color="textMuted">
        {t('admin.plusOffer')}
      </Text>
      {isBuying ? (
        <Callout.Root tone="accent" icon="credit-card">
          <Callout.Title>{t('admin.plusBuying')}</Callout.Title>
        </Callout.Root>
      ) : null}
      {children}
      {isOpen ? (
        <Suspense fallback={<Spinner />}>
          <PlusPlans acts={acts} />
        </Suspense>
      ) : (
        <Row>
          <Button size="sm" label={t('admin.plusSeePlans')} onPress={() => setIsOpen(true)} />
        </Row>
      )}
      <KeyEntry acts={acts} />
    </Box>
  );
}

function KeyEntry({ acts }: Readonly<{ acts: PlusActs }>) {
  const t = useT();
  const [key, setKey] = useState('');
  return (
    <Box gap={12}>
      <Field.Root label={t('admin.plusKey')} value={key} onValueChange={setKey}>
        <Field.Input placeholder="KROMA-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" />
        <Field.Hint>{t('admin.plusKeyHint')}</Field.Hint>
      </Field.Root>
      <Row>
        <Button
          size="sm"
          variant="outline"
          label={t('admin.plusUseKey')}
          disabled={acts.busy || key.trim() === ''}
          onPress={() => void acts.activate(key)}
        />
      </Row>
    </Box>
  );
}
