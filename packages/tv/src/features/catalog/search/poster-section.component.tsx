import { Box, Grid, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const GAP = 24;
const MIN_POSTER_W = 250;

interface PosterSectionProps {
  title: string;
  /** The room its posters share, as `resultsWidth` gives it. */
  width?: number;
  children: ReactNode;
}

/** Posters under the heading that says what they are, as many across as the pane holds. */
export function PosterSection({ title, width, children }: Readonly<PosterSectionProps>) {
  return (
    <Box gap={18}>
      <Text variant="subheadingTv" accessibilityRole="header">
        {title}
      </Text>
      <Grid width={width} min={MIN_POSTER_W} gap={GAP}>
        {children}
      </Grid>
    </Box>
  );
}
