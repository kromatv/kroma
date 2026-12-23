import { IconArrowsHorizontal } from '@tabler/icons-react';
import { type PointerEvent, type ReactNode, useState } from 'react';

export interface ComparisonProps {
  /** The picture under the left half. */
  before: { src: string; label: ReactNode };
  /** The picture under the right half. */
  after: { src: string; label: ReactNode; alt: string };
  /** What the line between them does, for a reader who cannot see it. */
  name: string;
}

interface Shared {
  /** How much of the width shows the picture before, in percent. */
  share: number;
}

const START = 50;

const fill = 'size-full object-cover';

function shareAt({ currentTarget, clientX }: PointerEvent<HTMLElement>): number {
  const { left, width } = currentTarget.getBoundingClientRect();
  return Math.min(100, Math.max(0, ((clientX - left) / width) * 100));
}

const label =
  'absolute bottom-4 rounded-full bg-black/65 px-3.5 py-1.5 text-xs sm:bottom-6 sm:text-sm';

function Pictures({ before, after, share }: Readonly<Omit<ComparisonProps, 'name'> & Shared>) {
  const size = { width: 1200, height: 504 };
  return (
    <>
      <img src={after.src} alt={after.alt} {...size} loading="lazy" className={fill} />
      <img
        src={before.src}
        alt=""
        {...size}
        loading="lazy"
        className={`absolute inset-0 ${fill}`}
        style={{ clipPath: `inset(0 ${100 - share}% 0 0)` }}
      />
      <p dir="auto" className={`${label} left-4 sm:left-6`}>
        {before.label}
      </p>
      <p dir="auto" className={`${label} right-4 sm:right-6`}>
        {after.label}
      </p>
    </>
  );
}

/** Two versions of one picture, and a line between them that the pointer or the
 *  arrow keys move. */
export function Comparison({ name, ...pictures }: Readonly<ComparisonProps>) {
  const [share, setShare] = useState(START);
  return (
    <div
      dir="ltr"
      onPointerMove={(event) => setShare(shareAt(event))}
      className="comparison relative overflow-hidden rounded-[1.25rem] sm:rounded-[1.75rem]"
    >
      <Pictures {...pictures} share={share} />
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(share)}
        aria-label={name}
        onChange={({ target }) => setShare(Number(target.value))}
        className="peer sr-only"
      />
      <span className="comparison-line" style={{ left: `${share}%` }} aria-hidden>
        <IconArrowsHorizontal size={20} stroke={2} />
      </span>
    </div>
  );
}
