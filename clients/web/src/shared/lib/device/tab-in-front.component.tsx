import type { PageInFrontProps } from '@kromatv/app';
import { useTabShown } from '#web/shared/lib/device/use-tab-shown.hook';

/** Draws its children told whether the tab is the one being looked at. */
export function TabInFront({ children }: Readonly<PageInFrontProps>) {
  return children(useTabShown());
}
