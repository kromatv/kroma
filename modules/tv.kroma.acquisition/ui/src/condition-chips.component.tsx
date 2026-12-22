import { useT } from '@kromatv/module-sdk';
import { Box, Row, Text } from '@kromatv/ui/kit';
import { modeOf } from './condition-mode';
import { useConditionText } from './condition-text.hook';
import type { Condition } from './rules-schemas';

const MAX_CHIPS = 4;

const CHIP_INK = {
  required: 'text',
  optional: 'textMuted',
  excluded: 'dangerHover',
} as const;

export function ConditionChips({ conditions }: Readonly<{ conditions: readonly Condition[] }>) {
  const t = useT();
  const conditionText = useConditionText();
  const shown = conditions
    .slice(0, MAX_CHIPS)
    .map((condition) => ({ line: conditionText(condition), ink: CHIP_INK[modeOf(condition)] }));
  const rest = conditions.length - shown.length;
  return (
    <Row wrap gapX={6} gapY={4}>
      {shown.map(({ line, ink }) => (
        <Box key={line} radius="pill" bg="tint/8" px={8} py={1} maxW={260}>
          <Text variant="meta" color={ink} lines={1}>
            {line}
          </Text>
        </Box>
      ))}
      {rest > 0 ? (
        <Text variant="meta" color="textDim">
          {t('acq.conditionMore', { count: rest })}
        </Text>
      ) : null}
    </Row>
  );
}
