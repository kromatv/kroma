import type { ReactNode } from 'react';
import { MyListProvider } from '#tv/app/providers/mylist.component';
import { NotInterestedProvider } from '#tv/app/providers/not-interested.component';
import { WatchedProvider } from '#tv/app/providers/watched.component';

/** Every mark the viewer puts on a title by hand: on their list, watched, or
 * turned down. It sits under the home's rows, which a refusal asks again. */
export function TitleMarksProvider({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <MyListProvider>
      <WatchedProvider>
        <NotInterestedProvider>{children}</NotInterestedProvider>
      </WatchedProvider>
    </MyListProvider>
  );
}
