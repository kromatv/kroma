import { styles, Text, fontSizes as textSizes, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const sizes = styles({
  base: { fontSize: textSizes.pageTitle },
  md: { fontSize: textSizes.pageTitleMedium },
  lg: { fontSize: textSizes.pageTitleWide },
  tv: { fontSize: textSizes.pageTitleTv },
});

/** The heading of a browse page, scaled with the window. */
export function BrowseTitle({ children }: Readonly<{ children: ReactNode }>) {
  const step = useBreakpoint();
  return (
    <Text variant="hero" accessibilityRole="header" style={sizes[step]}>
      {children}
    </Text>
  );
}
