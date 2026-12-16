import { createMarkedIds } from '#tv/shared/providers/marked-ids';

const myList = createMarkedIds('MyList', {
  load: (client) => client.playback.myList(),
  mark: (client, id) => client.playback.addToList(id),
  unmark: (client, id) => client.playback.removeFromList(id),
});

/** "My List": the titles the viewer bookmarked, the same list as on the web. */
export const MyListProvider = myList.Provider;
export const useMyList = myList.useMarks;
