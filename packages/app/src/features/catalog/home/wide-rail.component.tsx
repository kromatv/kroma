import { entryBackdrop, entryTitle, type HomeEntry } from '@kromatv/core';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { type LandscapeTile, landscapeWidth } from '#app/shared/layout/landscape-tile';
import { LandscapeRail } from './landscape-rail.component';
import { heldPage, type RowEntry, titleTarget } from './row-entry';

const progressOf = (entry: HomeEntry): number | null =>
  entry.type === 'show' && entry.show.progress != null ? entry.show.progress / 100 : null;

function useWideTiles(entries: readonly RowEntry[]): LandscapeTile[] {
  const { client, imageUrl, openTitle } = useAppPlatform();
  const artWidth = landscapeWidth(usePageWidth());
  return entries.map(({ entry, note }) => {
    const target = titleTarget(entry);
    return {
      key: target.id,
      title: entryTitle(entry),
      detail: note,
      art: client && imageUrl(entryBackdrop(client, entry, artWidth)),
      progress: progressOf(entry),
      onPress: () => openTitle(target),
      target,
      held: heldPage(entry),
    };
  });
}

/** A section on backdrops, the server's note under each title and a show's progress over it. */
export function WideRail({ entries }: Readonly<{ entries: readonly RowEntry[] }>) {
  return <LandscapeRail tiles={useWideTiles(entries)} />;
}
