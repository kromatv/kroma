import { Box, useSidebar } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useNavActions } from '#web/shared/ui/nav-actions';

interface NavHeaderProps {
  brand: ReactNode;
  mark?: ReactNode;
}

/**
 * The sidebar's pinned top, the catalogue's and the console's alike: the brand
 * and the controls every navigation band carries. Folded, the brand gives way
 * to its `mark` and the controls stack under it; in a phone's sheet, the page's
 * top bar already carries the controls.
 */
export function NavHeader({ brand, mark }: Readonly<NavHeaderProps>) {
  const actions = useNavActions();
  const { folded, narrow } = useSidebar();
  if (folded) {
    return (
      <Box align="center" gap={2}>
        <Box h={40} center>
          {mark}
        </Box>
        {actions}
      </Box>
    );
  }
  return (
    <Box row align="center" gap={2} minH={40}>
      <Box flex minW={0} ps={8}>
        {brand}
      </Box>
      {narrow ? null : actions}
    </Box>
  );
}
