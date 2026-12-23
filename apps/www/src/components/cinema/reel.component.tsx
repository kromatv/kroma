import type { Ref } from 'react';

const SMALL = { name: 'films-960.mp4', type: 'video/mp4; codecs="avc1.64001e"' };
const LARGE = {
  name: 'films-1440.mp4',
  type: 'video/mp4; codecs="avc1.64001f"',
  media: '(min-width: 701px)',
};

/** For a browser that has no H.264. The others have it in their hardware, and not always this. */
const FREE = { name: 'films-960-av1.mp4', type: 'video/mp4; codecs="av01.0.04M.08"' };

const FILES = { small: [SMALL, FREE], large: [LARGE, SMALL, FREE] };

export interface ReelProps {
  ref: Ref<HTMLVideoElement>;
  /** How large it is seen. Defaults to `small`, for a screen that is a part of a scene. */
  size?: keyof typeof FILES;
  /** The second it starts from. */
  from?: number;
}

/** The films of the home page, for a live scene to put on its screens. Nobody sees the element
 *  itself, and nothing is fetched before the film plays. */
export function Reel({ ref, size = 'small', from = 0 }: Readonly<ReelProps>) {
  const start = from ? `#t=${from}` : '';
  return (
    <div aria-hidden className="reel">
      <video ref={ref} muted loop playsInline preload="none" className="size-full">
        {FILES[size].map(({ name, ...file }) => (
          <source key={name} src={`/reel/${name}${start}`} {...file} />
        ))}
      </video>
    </div>
  );
}
