import { Box, Rail, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const sDefinition = styles({
  overline: { color: 'accentText', mb: -10 },
  reason: { color: 'textDim', mt: -10 },
});

interface HomeRowProps {
  title: string;
  reason?: string | null;
  overline?: string;
  children: ReactNode;
}

/** One titled row of the home, with the quiet line saying why it is offered,
 * and above its title the line that features it, when the page does. Its
 * child is the row's `<Rail.List>`. */
export function HomeRow({ title, reason, overline, children }: Readonly<HomeRowProps>) {
  const s = useStyles(sDefinition);

  return (
    <Box mb={8} mt={overline ? 34 : 18}>
      <Rail.Root>
        {overline ? (
          <Rail.Title variant="overlineTv" style={s.overline}>
            {overline}
          </Rail.Title>
        ) : null}
        <Rail.Title variant={overline ? 'titleTv' : 'subheadingTv'}>{title}</Rail.Title>
        {reason ? (
          <Rail.Title variant="captionTv" style={s.reason}>
            {reason}
          </Rail.Title>
        ) : null}
        {children}
      </Rail.Root>
    </Box>
  );
}
