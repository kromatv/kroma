import type { MediaItem } from '@kromatv/client/media';
import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';

/** What opens the page of a title: the show's for an episode of one. */
export function useTitlePage({ id, showId }: MediaItem) {
  const t = useT();
  const router = useRouter();
  return showId
    ? ({
        icon: 'device-tv',
        label: t('content.openShow'),
        run: () => router.push(`/show/${showId}`),
      } as const)
    : ({
        icon: 'info-circle',
        label: t('content.seeDetails'),
        run: () => router.push(`/item/${id}`),
      } as const);
}
