import type { RefObject } from 'react';
import { SCENES } from '#site/lib/reel';

export interface FilmTimelineProps {
  barRef: RefObject<HTMLDivElement | null>;
  current: string;
  onSeek: (seconds: number) => void;
}

/** One button per film, as long as its scene. The hook fills the bars. */
export function FilmTimeline({ barRef, current, onSeek }: Readonly<FilmTimelineProps>) {
  return (
    <div ref={barRef} className="film-timeline flex flex-1 gap-1" dir="ltr">
      {SCENES.map(({ id, title, from, span }) => (
        <button
          key={id}
          type="button"
          aria-label={title}
          aria-current={id === current}
          onClick={() => onSeek(from)}
          style={{ flexGrow: span }}
          className="group flex h-11 basis-0 cursor-pointer items-center"
        >
          <span className="block h-1 w-full overflow-hidden rounded-full bg-white/30 transition-[height] duration-200 group-hover:h-2">
            <span className="film-played block size-full origin-left scale-x-0 bg-white" />
          </span>
        </button>
      ))}
    </div>
  );
}
