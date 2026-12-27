import type { SharePressProps } from '@kromatv/app';
import { useSharePage } from '#web/shared/lib/device/use-share-page.hook';

/** Draws its children handed the press that shares a page of this server. */
export function SharePress({ children }: Readonly<SharePressProps>) {
  const sharePage = useSharePage();
  return children((path) => void sharePage(path));
}
