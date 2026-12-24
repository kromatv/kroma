import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const DIAMETER = 68;
const NAME_W = 280;

/** The size of every round of a title page's action row. */
export const ROUND = { diameter: DIAMETER, glyph: 28 } as const;

interface NamedRoundProps {
  name: string;
  shown: boolean;
  children: ReactNode;
}

/** A round button with its name under it while `shown`, wider than the button
 * and taking no room in the row. */
export function NamedRound({ name, shown, children }: Readonly<NamedRoundProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box>
      {children}
      {shown ? (
        <Box style={s.name}>
          <Text variant="labelTv" textAlign="center" lines={1}>
            {name}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

const sDefinition = styles({
  name: { absolute: true, top: DIAMETER + 14, start: (DIAMETER - NAME_W) / 2, w: NAME_W },
});
