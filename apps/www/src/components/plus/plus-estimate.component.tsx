import { intlLocale } from '@kromatv/i18n';
import { useId } from 'react';
import { Choice } from '#site/components/choice.component';
import { getLocale } from '#site/lib/i18n';
import { MOST_FILMS_A_WEEK, monthlyUse, roundSize, type Watching } from '#site/lib/plus-estimate';
import { m } from '#site/paraglide/messages';

const QUALITIES = [
  { value: 'hd', label: 'HD' },
  { value: 'uhd', label: '4K' },
] as const;

export interface PlusEstimateProps {
  watching: Watching;
  onChange: (watching: Watching) => void;
}

function Films({ watching, onChange }: Readonly<PlusEstimateProps>) {
  const id = useId();
  return (
    <div>
      <div className="flex items-end justify-between gap-6">
        <label htmlFor={id} className="max-w-md text-pretty text-xl font-semibold leading-snug">
          {m.plus_estimate_label()}
        </label>
        <output
          htmlFor={id}
          className="font-display text-6xl font-extrabold leading-none tracking-tight tabular-nums"
        >
          {watching.filmsAWeek}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={1}
        max={MOST_FILMS_A_WEEK}
        value={watching.filmsAWeek}
        onChange={(event) => onChange({ ...watching, filmsAWeek: event.target.valueAsNumber })}
        className="mt-7 h-11 w-full cursor-pointer accent-white"
      />
    </div>
  );
}

/** Asks how much is watched away from home, in films rather than in terabytes. */
export function PlusEstimate({ watching, onChange }: Readonly<PlusEstimateProps>) {
  const size = roundSize(monthlyUse(watching), intlLocale(getLocale()));
  return (
    <div className="plus-tile mt-14 grid items-center gap-x-14 gap-y-8 p-7 sm:p-10 lg:grid-cols-[1fr_auto]">
      <Films watching={watching} onChange={onChange} />
      <div className="flex items-center justify-between gap-6 lg:flex-col lg:items-end lg:gap-5">
        <Choice
          name={m.plus_estimate_quality()}
          options={QUALITIES}
          value={watching.quality}
          onChoose={(quality) => onChange({ ...watching, quality })}
        />
        <p aria-live="polite" className="text-end font-medium text-muted">
          {m.plus_estimate_use({ size })}
        </p>
      </div>
    </div>
  );
}
