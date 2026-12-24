import { intlLocale } from '@kromatv/i18n';
import { lazy, useState } from 'react';
import { Dial } from '#site/components/workshop/dial.component';
import { Exhibit } from '#site/components/workshop/exhibit.component';
import { useLang } from '#site/lib/i18n';
import type { Drawn } from '#site/lib/workshop/drawn';

const LiveFarAway = lazy(() =>
  import('#site/components/workshop/live-far-away.component').then((mod) => ({
    default: mod.LiveFarAway,
  })),
);

const [CLOSEST, FARTHEST] = [1.15, 24];

const WHOLE: Drawn = { hairs: 90_000, triangles: 181_956 };

const COUNTED = ['hairs', 'triangles'] as const satisfies readonly (keyof Drawn)[];

export interface FarAwayProps {
  label: string;
  caption: string;
  /** What the dial is called, and what is counted. */
  names: Record<'away' | 'hairs' | 'triangles', string>;
}

interface WalkProps extends Pick<FarAwayProps, 'names'> {
  far: number;
  drawn: Drawn;
  onWalk: (far: number) => void;
}

const metresTo = (far: number) => CLOSEST * (FARTHEST / CLOSEST) ** far;

function Walk({ names, far, drawn, onWalk }: Readonly<WalkProps>) {
  const locale = intlLocale(useLang());
  const metres = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'meter',
    maximumFractionDigits: 1,
  });
  return (
    <>
      <Dial name={names.away} value={far} reads={metres.format(metresTo(far))} onTurn={onWalk} />
      <div className="flex gap-10">
        {COUNTED.map((what) => (
          <p key={what} className="m-0 text-sm text-muted">
            <strong className="block font-display text-2xl text-text sm:text-3xl">
              {new Intl.NumberFormat(locale).format(drawn[what])}
            </strong>
            {names[what]}
          </p>
        ))}
      </div>
    </>
  );
}

/** Counts the hairs of a Kromie while the reader walks away from it. */
export function FarAway({ label, caption, names }: Readonly<FarAwayProps>) {
  const [far, setFar] = useState(0.25);
  const [drawn, setDrawn] = useState(WHOLE);
  return (
    <Exhibit
      still="kromie-far-away"
      label={label}
      caption={caption}
      controls={<Walk names={names} far={far} drawn={drawn} onWalk={setFar} />}
    >
      <LiveFarAway away={metresTo(far)} onDrawn={setDrawn} />
    </Exhibit>
  );
}
