import { ItemId } from '@kromatv/client/media';
import { createMarkedIds } from '#tv/shared/providers/marked-ids';

const watched = createMarkedIds('Watched', {
  load: (client) => client.playback.watched(),
  mark: (client, id) => client.playback.markWatched(ItemId.parse(id)),
  unmark: (client, id) => client.playback.unmarkWatched(ItemId.parse(id)),
});

/** The titles the viewer watched or marked as watched, shared by every tile and page. */
export const WatchedProvider = watched.Provider;
export const useWatched = watched.useMarks;
