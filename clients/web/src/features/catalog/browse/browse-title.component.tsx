import { styles, Text, fontSizes as textSizes, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const titleDefinition = styles({
  base: { fontSize: textSizes.pageTitle },
  md: { fontSize: textSizes.pageTitleMedium },
  lg: { fontSize: textSizes.pageTitleWide },
  tv: { fontSize: textSizes.pageTitleTv },
});

/** The heading of a browse page, scaled with the window. */
export function BrowseTitle({ children }: Readonly<{ children: ReactNode }>) {
  const sizes = useStyles(titleDefinition);
  const step = useBreakpoint();
  return (
    <Text variant="hero" accessibilityRole="header" style={sizes[step]}>
      {children}
    </Text>
  );
}
