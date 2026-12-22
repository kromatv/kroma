import { useT } from '@kromatv/ui';
import type { TitleViewer } from '#web/shared/lib/catalog/title-view';
import { useAuth } from '#web/shared/lib/providers/auth';

/** Who a title page is built for on this screen. */
export function useTitleViewer(): TitleViewer {
  const t = useT();
  const { client, user } = useAuth();
  return { client, t, user };
}
