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
    return (
      <span className="block h-[clamp(2.75rem,5vw,4.5rem)] w-28 rounded-xl bg-wash motion-safe:animate-pulse" />
    );
  }
  const value = pick(stats);
  return (
    <span className="block font-display text-[clamp(2.75rem,5vw,4.5rem)] font-extrabold leading-none tracking-[-0.04em]">
      {value === undefined ? HIDDEN : value.toLocaleString(intlLocale(getLocale()))}
    </span>
  );
}

export function SponsorFigures({ state }: Readonly<{ state: StatsState }>) {
  const stats = state.kind === 'ready' ? state.stats : null;
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-12 lg:grid-cols-4">
      {FIGURES.map(({ id, label, pick }) => (
        <div key={id} className="flex flex-col-reverse justify-end gap-3">
          <dt className="text-lg text-muted">{label()}</dt>
          <dd>
            <Value stats={stats} pick={pick} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
