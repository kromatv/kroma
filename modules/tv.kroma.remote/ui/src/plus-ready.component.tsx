import { useT } from '@kromatv/module-sdk';
import { Box, Button, Icon, Row, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { PlusActs } from './use-plus-acts.hook';

interface PlusReadyProps {
  licenceKey: string;
  acts: PlusActs;
  /** What to choose before the licence is used. */
  children: ReactNode;
}

/** A licence bought on KROMA's site, one press away from this server. */
export function PlusReady({ licenceKey, acts, children }: Readonly<PlusReadyProps>) {
  const t = useT();
  return (
    <Box gap={20}>
      <Row wrap between gap={20}>
        <Row shrink={1} minW={0} gap={14}>
          <Row center w={40} h={40} shrink={0} radius="md" bg="accent/16">
            <Icon name="key" size={20} thickness={1.8} color="accent" />
          </Row>
          <Box shrink={1} minW={0}>
            <Text variant="cardTitle">{t('admin.plusReady')}</Text>
            <Text variant="meta" color="textDim" mt={2}>
              {t('admin.plusReadyHint')}
            </Text>
            <Text variant="meta" color="textMuted" font="mono" mt={6}>
              {licenceKey}
            </Text>
          </Box>
        </Row>
        <Button
          variant="primary"
          label={t('admin.plusTurnOn')}
          disabled={acts.busy}
          onPress={() => void acts.activate(licenceKey)}
        />
      </Row>
      {children}
    </Box>
  );
}
