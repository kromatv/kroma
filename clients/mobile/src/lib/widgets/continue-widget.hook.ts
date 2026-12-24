import { continueData } from '@kromatv/app/widgets';
import { widgets } from '@kromatv/widgets/native';
import { useEffect } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useResumeList } from '#mobile/lib/resume-list.hook';
import { useClient } from '#mobile/lib/session';

/** Keeps the Continue widget on the resume list the home shows, and empties
 * every widget when the profile it showed is left. */
export function useContinueWidget(): void {
  const client = useClient();
  const t = useT();
  const { data: items } = useResumeList();

  useEffect(() => {
    if (!widgets || !items) {
      return;
    }
    const { data, images } = continueData(items, { client, t });
    void widgets.publish('continue', data, images).catch(() => undefined);
  }, [items, client, t]);

  useEffect(() => () => void widgets?.clear().catch(() => undefined), []);
}
