import { intlLocale } from '@kromatv/i18n';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { Container } from '#site/components/container.component';
import type { GlobePin } from '#site/components/stats/globe/model';
import { GlobeView } from '#site/components/stats/globe-view.component';
import type { StatsState } from '#site/components/stats/use-stats.hook';
import { Lead, PageTitle } from '#site/components/title.component';
import { centroidOf } from '#site/lib/country-centroids';
import { displayName } from '#site/lib/display-name';
import { flagUrl } from '#site/lib/flags';
import { getLocale } from '#site/lib/i18n';
import { relativeTime } from '#site/lib/relative-time';
import type { Stats } from '#site/lib/stats';
import { m } from '#site/paraglide/messages';

function toPins(countries: Stats['countries'], name: (code: string) => string): GlobePin[] {
  return countries.flatMap(({ key, n }) => {
    const centroid = centroidOf(key);
    if (!centroid) {
      return [];
    }
    return [
      { code: key, label: name(key), flag: flagUrl(key), n, lat: centroid[0], lng: centroid[1] },
    ];
  });
}

export function StatsHero({ state }: Readonly<{ state: StatsState }>) {
  const locale = getLocale();
  const { canvas, lamp, words } = useBeams();
  const stats = state.kind === 'ready' ? state.stats : null;
  const pins = toPins(stats?.countries ?? [], displayName('region', locale));

  return (
    <section className="stage-top relative isolate overflow-hidden">
      <BeamCanvas canvas={canvas} />
      <Container className="pb-14 pt-14 sm:pb-20 sm:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] lg:gap-16">
          <div ref={words}>
            <PageTitle className="text-[clamp(2.75rem,5.4vw,4.75rem)]">{m.stats_title()}</PageTitle>
            <Lead className="mt-6 text-text">{m.stats_intro()}</Lead>
            <Headline state={state} locale={locale} />
          </div>
          <div className="relative mx-auto w-full max-w-[33rem]">
            <span ref={lamp} className="absolute left-1/2 top-[46%]" />
            <GlobeView pins={pins} ground="dark" label={m.stats_globe_label()} />
            <p className="mt-3 text-center text-sm">{m.stats_globe_caption()}</p>
          </div>
        </div>
      </Container>
    </section>
  );
}

function Headline({ state, locale }: Readonly<{ state: StatsState; locale: string }>) {
  return (
    <div className="mt-12">
      {state.kind === 'loading' && (
        <output
          aria-label={m.stats_loading()}
          className="block h-28 w-56 rounded-2xl bg-wash motion-safe:animate-pulse sm:h-36"
        />
      )}
      {state.kind === 'failed' && <Lead>{m.stats_failed()}</Lead>}
      {state.kind === 'ready' && (
        <Count stats={state.stats} fetchedAt={state.fetchedAt} locale={locale} />
      )}
    </div>
  );
}

interface CountProps {
  stats: Stats;
  fetchedAt: number;
  locale: string;
}

function Count({ stats, fetchedAt, locale }: Readonly<CountProps>) {
  const count = (n: number) => n.toLocaleString(intlLocale(locale));
  const one = (n: number) => new Intl.PluralRules(locale).select(n) === 'one';
  const countries = stats.located?.countries;
  const devices = stats.clients.total;
  const settling = stats.settling ?? 0;
  const parts = [
    countries !== undefined &&
      (one(countries)
        ? m.stats_hero_countries_one({ n: count(countries) })
        : m.stats_hero_countries_other({ n: count(countries) })),
    one(devices)
      ? m.stats_hero_devices_one({ n: count(devices) })
      : m.stats_hero_devices_other({ n: count(devices) }),
    settling > 0 &&
      (one(settling)
        ? m.stats_hero_settling_one({ n: count(settling) })
        : m.stats_hero_settling_other({ n: count(settling) })),
  ].filter(Boolean);

  return (
    <>
      <p className="font-display text-[clamp(6rem,13vw,11rem)] font-extrabold leading-[0.82] tracking-[-0.055em]">
        {count(stats.instances)}
      </p>
      <p className="mt-7 text-xl font-semibold">{m.stats_tile_instances()}</p>
      <p className="mt-1 text-lg text-muted">{parts.join(', ')}</p>
      <p className="mt-4 text-sm text-muted">{m.stats_tile_instances_hint()}</p>
      <p
        className="mt-1 text-sm text-muted"
        title={new Date(stats.updatedAt * 1000).toLocaleString(intlLocale(locale))}
      >
        {m.stats_updated({ when: relativeTime(stats.updatedAt, fetchedAt, locale) })}
      </p>
    </>
  );
}
