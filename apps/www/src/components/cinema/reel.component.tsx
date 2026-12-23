import type { Ref } from 'react';

const FILES = [
  { name: 'films-960.mp4', type: 'video/mp4', media: '(max-width: 700px)' },
  { name: 'films-1920.mp4', type: 'video/mp4; codecs="av01.0.08M.10"' },
  { name: 'films-1440.mp4', type: 'video/mp4' },
];

export interface ReelProps {
  ref: Ref<HTMLVideoElement>;
  /** The second it starts from. */
  from?: number;
}

/** The films of the home page, for a live scene to put on its screens. Nobody sees the element
 *  itself, and nothing is fetched before the film plays. */
export function Reel({ ref, from = 0 }: Readonly<ReelProps>) {
  const start = from ? `#t=${from}` : '';
  return (
    <div aria-hidden className="reel">
      <video ref={ref} muted loop playsInline preload="none" className="size-full">
        {FILES.map(({ name, ...file }) => (
          <source key={name} src={`/reel/${name}${start}`} {...file} />
        ))}
      </video>
    </div>
  );
}
