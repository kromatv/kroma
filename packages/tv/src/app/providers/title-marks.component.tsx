import type { ReactNode } from 'react';
import { MyListProvider } from '#tv/app/providers/mylist.component';
import { ReactionsProvider } from '#tv/app/providers/reactions';
import { WatchedProvider } from '#tv/app/providers/watched.component';

/** Every mark the viewer puts on a title by hand: on their list, watched, or
 * what they said of it. It sits under the home's rows, which a reaction asks
 * again. */
export function TitleMarksProvider({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <MyListProvider>
      <WatchedProvider>
        <ReactionsProvider>{children}</ReactionsProvider>
      </WatchedProvider>
    </MyListProvider>
  );
}
