import type { ReactNode } from 'react';
import { createMarkedIds } from '#tv/app/providers/marked-ids';
import { useRecommend } from '#tv/app/providers/recommend';

const refusals = createMarkedIds('NotInterested', {
  load: (client) => client.playback.notInterested(),
  mark: (client, id) => client.playback.markNotInterested(id),
  unmark: (client, id) => client.playback.unmarkNotInterested(id),
});

/** The titles the viewer turned down. Each change asks the home for its rows
 * again, so a row loses or regains the title. */
export function NotInterestedProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { refresh } = useRecommend();
  return <refusals.Provider onChange={refresh}>{children}</refusals.Provider>;
}

export const useNotInterested = refusals.useMarks;
