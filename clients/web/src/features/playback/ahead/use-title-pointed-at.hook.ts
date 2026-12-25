import { useEffect, useState } from 'react';
import { listen } from '#web/shared/lib/device/listen';

const RESTED_MS = { movies: 200, shows: 200, watch: 50 } as const;

type Kind = keyof typeof RESTED_MS;

/** A title a link leads to: its page, or the player where `kind` is `watch`. */
export interface TitlePointedAt {
  kind: Kind;
  id: string;
}

type Tell = (title: TitlePointedAt | null) => void;

const isKind = (word: string | undefined): word is Kind => word !== undefined && word in RESTED_MS;

function linkUnder({ target }: Event): string {
  const link = target instanceof Element ? target.closest('a') : null;
  return link?.pathname ?? '';
}

function titleAt(path: string): TitlePointedAt | null {
  const [, kind, id, more] = path.split('/');
  return isKind(kind) && id && more === undefined ? { kind, id } : null;
}

function follow(tell: Tell): () => void {
  let pointed = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const point = (event: Event) => {
    const path = linkUnder(event);
    if (path === pointed) {
      return;
    }
    const title = titleAt(path);
    pointed = path;
    clearTimeout(timer);
    timer = setTimeout(() => tell(title), RESTED_MS[title?.kind ?? 'movies']);
  };
  const stops = [listen(document, 'mousemove', point), listen(document, 'focusin', point)];
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
  };
}

/** The title whose link the mouse or the keyboard rests on. A finger rests on
 * none: it only scrolls past them. */
export function useTitlePointedAt(): TitlePointedAt | null {
  const [title, setTitle] = useState<TitlePointedAt | null>(null);
  useEffect(() => follow(setTitle), []);
  return title;
}
