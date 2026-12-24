import { useT } from '@kromatv/module-sdk';
import { Box, Row, Switch, Text } from '@kromatv/ui/kit';

interface PlusDirectProps {
  isWanted: boolean;
  onWant: (isWanted: boolean) => void;
}

/** Whether the licence also turns the direct connection on, asked before it is used. */
export function PlusDirect({ isWanted, onWant }: Readonly<PlusDirectProps>) {
  const t = useT();
  return (
    <Box gap={6}>
      <Row between gap={16}>
        <Text variant="cardTitle">{t('admin.plusDirect')}</Text>
        <Switch checked={isWanted} onCheckedChange={onWant} label={t('admin.plusDirect')} />
      </Row>
      <Text variant="meta" color="textDim">
        {t('admin.plusDirectHint')}
      </Text>
    </Box>
  );
}
