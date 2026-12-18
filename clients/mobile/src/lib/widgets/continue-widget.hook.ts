import { continueData } from '@kromatv/app/widgets';
import { widgets } from '@kromatv/widgets/native';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';

const RESUME_STALE_MS = 30_000;

/** Keeps the Continue widget on the resume list the home shows, and empties
 * every widget when the profile it showed is left. */
export function useContinueWidget(): void {
  const client = useClient();
  const t = useT();
  const { data: items } = useQuery({
    ...client.query.playback.continueWatching(),
    staleTime: RESUME_STALE_MS,
  });

  useEffect(() => {
    if (!widgets || !items) {
      return;
    }
    const { data, images } = continueData(items, { client, t });
    void widgets.publish('continue', data, images).catch(() => undefined);
  }, [items, client, t]);

  useEffect(() => () => void widgets?.clear().catch(() => undefined), []);
}
