import type { MediaItem } from '@kromatv/client/media';
import { type ComponentType, createContext, type ReactNode, Suspense, use } from 'react';

/** Gets `item` ready for the player of one shell. Draws nothing. */
export type AheadOfPlay = ComponentType<{ item: MediaItem }>;

interface Shell {
  Ahead: AheadOfPlay;
}

const ShellCtx = createContext<Shell>({ Ahead: () => null });

/** Puts under the screens what gets a title ready on this shell. */
export const FilmAheadProvider = ShellCtx.Provider;

/** Has the server write the first seconds of `item` while the page that offers it
 * is on screen, so that Play finds them there. Draws nothing. */
export function FilmAhead({ item }: Readonly<{ item?: MediaItem | null }>): ReactNode {
  const { Ahead } = use(ShellCtx);
  return item ? (
    <Suspense fallback={null}>
      <Ahead key={item.id} item={item} />
    </Suspense>
  ) : null;
}
