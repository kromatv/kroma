import { Box, Sidebar, useSidebar } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

/**
 * The sidebar's last line: what the shell keeps there, and the trigger that
 * folds the column to its icons and opens it again. The sheet a phone opens
 * closes on its own button instead.
 */
export function NavFold({ children }: Readonly<{ children?: ReactNode }>) {
  const { folded, narrow } = useSidebar();
  if (narrow) {
    return children;
  }
  return (
    <Box row align="center" justify={folded ? 'center' : undefined} gap={4}>
      {folded ? null : (
        <Box flex minW={0}>
          {children}
        </Box>
      )}
      <Sidebar.Trigger />
    </Box>
  );
}
