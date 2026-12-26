import { createContext, type ReactNode, use, useMemo, useState } from 'react';

interface BrandFilm {
  isOver: boolean;
  end: () => void;
}

const BrandFilmContext = createContext<BrandFilm>({ isOver: true, end: () => undefined });

/** Keeps for the whole app whether the brand film of this launch has left it. */
export function BrandFilmProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [isOver, setIsOver] = useState(false);
  const film = useMemo(() => ({ isOver, end: () => setIsOver(true) }), [isOver]);
  return <BrandFilmContext value={film}>{children}</BrandFilmContext>;
}

/** Whether the brand film has left the app, so that a dialog may open over it, and `end` to say
 *  that it has. */
export function useBrandFilm(): BrandFilm {
  return use(BrandFilmContext);
}
