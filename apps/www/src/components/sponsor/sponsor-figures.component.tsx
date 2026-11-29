import { intlLocale } from '@kromatv/i18n';
import type { StatsState } from '#site/components/stats/use-stats.hook';
import { getLocale } from '#site/lib/i18n';
import type { Stats } from '#site/lib/stats';
import { m } from '#site/paraglide/messages';

const HIDDEN = '-';

interface Figure {
  id: string;
  label: () => string;
  pick: (stats: Stats) => number | undefined;
}

const FIGURES: readonly Figure[] = [
  { id: 'servers', label: m.stats_tile_instances, pick: (stats) => stats.instances },
  {
    id: 'countries',
    label: m.sponsor_numbers_countries,
    pick: (stats) => stats.located?.countries,
  },
  { id: 'devices', label: m.stats_tile_clients, pick: (stats) => stats.clients.total },
  { id: 'titles', label: m.stats_tile_titles, pick: (stats) => stats.sizes?.titles },
];

function Value({ stats, pick }: Readonly<{ stats: Stats | null; pick: Figure['pick'] }>) {
  if (stats === null) {
    return <span className="block h-10 w-20 rounded-lg bg-wash motion-safe:animate-pulse" />;
  }
  const value = pick(stats);
  return (
    <span className="block font-display text-4xl font-extrabold leading-none text-text tabular-nums">
      {value === undefined ? HIDDEN : value.toLocaleString(intlLocale(getLocale()))}
    </span>
  );
}

export function SponsorFigures({ state }: Readonly<{ state: StatsState }>) {
  const stats = state.kind === 'ready' ? state.stats : null;
  return (
    <dl className="surface-hairline mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-4">
      {FIGURES.map(({ id, label, pick }) => (
        <div key={id} className="flex flex-col-reverse gap-3 bg-surface-1 p-5 sm:p-6">
          <dt className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-dim">
            {label()}
          </dt>
          <dd>
            <Value stats={stats} pick={pick} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
