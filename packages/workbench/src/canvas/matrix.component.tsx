import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import { colors } from '@kromatv/ui/tokens';
import type { ReactNode } from 'react';
import type { Args, MatrixRow } from '../story/derive';

interface MatrixProps {
  rows: readonly MatrixRow[];
  args: Args;
  render: (args: Args) => ReactNode;
}

/** One labelled row per variant group, every other axis held at its current
 * value: deliberately not the full cartesian product. */
function Matrix({ rows, args, render }: Readonly<MatrixProps>) {
  if (rows.length === 0) {
    return (
      <Text variant="meta" color="textDim">
        This component declares no variants.
      </Text>
    );
  }
  return (
    <Box gap={36}>
      {rows.map((row) => (
        <VariantRow key={row.group} row={row} args={args} render={render} />
      ))}
    </Box>
  );
}

function VariantRow({
  row: { group, options },
  args,
  render,
}: Readonly<Omit<MatrixProps, 'rows'> & { row: MatrixRow }>) {
  const s = useStyles(sDefinition);
  return (
    <Box gap={14}>
      <Box row align="center" gap={12}>
        <Text variant="overline" color="accent">
          {group}
        </Text>
        <Box flex h={1} bg={colors.border} />
      </Box>
      <Box row wrap gap={24} align="flex-start">
        {options.map((option) => (
          <Box key={String(option)} gap={10} align="flex-start">
            {render({ ...args, [group]: option })}
            <Text variant="meta" color="textDim" style={s.cellLabel}>
              {String(option)}
            </Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

const sDefinition = styles({ cellLabel: { fontSize: 11.5 } });

export { Matrix };
