import type { KromaClient } from '@kromatv/client';
import type { ShowId, UpNext } from '@kromatv/client/media';
import { useAnswer } from '#tv/features/catalog/use-answer.hook';
import { useConnection } from '#tv/shared/providers/connection';
import { useClient, useNav } from '#tv/shared/navigation/router';

const readUpNext = (client: KromaClient, showId: ShowId | null) =>
  showId === null ? Promise.resolve(null) : client.playback.upNext(showId);

/** The episode a series continues with, as the series screen asks for it;
 * null until the server answers, and for no series at all. */
export function useUpNext(showId: ShowId | null): UpNext | null {
  return useAnswer(readUpNext, showId).value;
}

/** Opens a series' screen from its id: the loaded catalogue's copy when it
 * holds one, else the server's. */
export function useOpenShow(): (showId: ShowId) => void {
  const nav = useNav();
  const client = useClient();
  const { shows } = useConnection();
  return (showId) => {
    const known = shows.find((show) => show.id === showId);
    if (known) {
      nav.go('show', { show: known });
      return;
    }
    client.media.show(showId).then(
      (detail) => nav.go('show', { show: detail.show }),
      () => undefined,
    );
  };
}
