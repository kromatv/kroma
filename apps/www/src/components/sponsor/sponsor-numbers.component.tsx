import { IconArrowRight } from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { BandHeading } from '#site/components/home/heading.component';
import { L } from '#site/components/localized-link';
import { useStats } from '#site/components/stats/use-stats.hook';
import { getLocale } from '#site/lib/i18n';
import type { Stats } from '#site/lib/stats';
import { m } from '#site/paraglide/messages';

const HIDDEN = '-';

function figuresOf(stats: Stats | null) {
  return [
    { id: 'servers', label: m.stats_tile_instances(), value: stats?.instances },
    { id: 'countries', label: m.sponsor_numbers_countries(), value: stats?.located?.countries },
    { id: 'devices', label: m.stats_tile_clients(), value: stats?.clients.total },
    { id: 'titles', label: m.stats_tile_titles(), value: stats?.sizes?.titles },
  ];
}

function Value({ value, loading }: Readonly<{ value: number | undefined; loading: boolean }>) {
  if (loading) {
    return <span className="block h-10 w-20 rounded-lg bg-wash motion-safe:animate-pulse" />;
  }
  return (
    <span className="block font-display text-4xl font-extrabold leading-none text-text tabular-nums">
      {value === undefined ? HIDDEN : value.toLocaleString(getLocale())}
    </span>
  );
}

function NumbersHeading() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-2xl">
        <BandHeading eyebrow={m.sponsor_numbers_eyebrow()} heading={m.sponsor_numbers_heading()} />
        <p className="mt-4 text-pretty leading-relaxed text-muted">{m.sponsor_numbers_lead()}</p>
      </div>
      <L
        to="/stats"
        className="group inline-flex items-center gap-1.5 text-sm font-semibold text-accent-text"
      >
        {m.sponsor_numbers_link()}
        <IconArrowRight
          size={16}
          stroke={2}
          aria-hidden
          className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
        />
      </L>
    </div>
  );
}

function Figures({ stats }: Readonly<{ stats: Stats | null }>) {
  return (
    <dl className="surface-hairline mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-4">
      {figuresOf(stats).map(({ id, label, value }) => (
        <div key={id} className="flex flex-col-reverse gap-3 bg-surface-1 p-5 sm:p-6">
          <dt className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-dim">
            {label}
          </dt>
          <dd>
            <Value value={value} loading={stats === null} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SponsorNumbers() {
  const state = useStats();
  if (state.kind === 'failed') {
    return null;
  }
  return (
    <section className="py-12 sm:py-16">
      <Container>
        <NumbersHeading />
        <Figures stats={state.kind === 'ready' ? state.stats : null} />
      </Container>
    </section>
  );
}
