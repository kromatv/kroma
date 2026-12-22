import type { RequestKind } from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { toast } from '@kromatv/ui/kit';
import { useAcquisitionApi } from './api.hook';
import { useAttempt } from './use-attempt.hook';

interface MonitoredTitle {
  kind: RequestKind;
  tmdbId: number;
  onChanged: () => Promise<void>;
}

/** Picks the profile of one title, `null` for the default one. */
export function useTitleProfile({ kind, tmdbId, onChanged }: MonitoredTitle) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const { busy, error, attempt } = useAttempt();
  const pick = (profileId: string | null) =>
    attempt(async () => {
      await acquisition.setTitleProfile(kind, tmdbId, profileId);
      await onChanged();
      toast({ message: t('acq.profileChanged'), tone: 'success', icon: 'check' });
    });
  return { busy, error, pick };
}
