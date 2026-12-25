import type { ItemId } from '@kromatv/client/media';
import { useCast } from '@kromatv/ui';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';

export function usePlay() {
  const router = useRouter();
  const { active, playOn } = useCast();

  const play = useCallback(
    async (itemId: string, positionMs = 0) => {
      if (active) {
        const failure = await playOn(active.id, itemId as ItemId, { positionMs });
        if (!failure) {
          router.push('/cast');
          return;
        }
        // The television did not take it, so it plays here.
      }
      router.push(`/player/${itemId}` as never);
    },
    [active, playOn, router],
  );

  return { device: active, play };
}
