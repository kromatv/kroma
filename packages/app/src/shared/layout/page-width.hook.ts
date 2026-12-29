import { useSidebarWidth } from '@kromatv/ui/kit';
import { useWindowDimensions } from 'react-native';

/** The width a page lays out in: the window's, less the sidebar standing beside it. */
export function usePageWidth(): number {
  return useWindowDimensions().width - useSidebarWidth();
}
