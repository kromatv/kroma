import { intlLocale } from '@kromatv/i18n';
import { lazy, useState } from 'react';
import { Dial } from '#site/components/workshop/dial.component';
import { Exhibit } from '#site/components/workshop/exhibit.component';
import { useLang } from '#site/lib/i18n';
import { type Dials, groomedBy, START } from '#site/lib/workshop/dials';

const LiveFurBall = lazy(() =>
  import('#site/components/workshop/live-fur-ball.component').then((mod) => ({
    default: mod.LiveFurBall,
  })),
);

export interface FurBallProps {
  label: string;
  caption: string;
  /** What each dial is called. */
  names: Record<keyof Dials, string>;
}

const DIALS = ['hairs', 'long', 'tufts', 'comb'] as const satisfies readonly (keyof Dials)[];

/** A ball of fur that the reader plants, grows, gathers in tufts and combs. */
export function FurBall({ label, caption, names }: Readonly<FurBallProps>) {
  const [dials, setDials] = useState(START);
  const { hairs, ...groomed } = groomedBy(dials);
  const count = new Intl.NumberFormat(intlLocale(useLang())).format(hairs);
  const controls = DIALS.map((dial) => (
    <Dial
      key={dial}
      name={names[dial]}
      value={dials[dial]}
      reads={dial === 'hairs' ? count : undefined}
      onTurn={(value) => setDials((before) => ({ ...before, [dial]: value }))}
    />
  ));
  return (
    <Exhibit
      still="fur-ball"
      label={label}
      caption={caption}
      controls={<div className="grid gap-x-10 gap-y-3 sm:grid-cols-2">{controls}</div>}
    >
      <LiveFurBall hairs={hairs} {...groomed} />
    </Exhibit>
  );
}
