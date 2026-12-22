import { useT } from '@kromatv/module-sdk';
import { Box, Progress, Row, Text } from '@kromatv/ui/kit';

interface PlusMeterProps {
  label: string;
  used: number;
  /** None when the licence sets no limit, which draws no bar. */
  included?: number | null;
  write: (amount: number) => string;
  hint?: string;
}

export function PlusMeter({ label, used, included, write, hint }: Readonly<PlusMeterProps>) {
  const t = useT();
  return (
    <Box gap={8}>
      <Row between gap={16}>
        <Text variant="meta">{label}</Text>
        <Text variant="meta" color="textDim" shrink={0}>
          {included
            ? t('admin.plusUsedOf', { used: write(used), included: write(included) })
            : write(used)}
        </Text>
      </Row>
      {included ? (
        <Progress
          value={used / included}
          color={used > included ? 'danger' : 'accent'}
          label={label}
        />
      ) : null}
      {hint ? (
        <Text variant="meta" color="textDim">
          {hint}
        </Text>
      ) : null}
    </Box>
  );
}
