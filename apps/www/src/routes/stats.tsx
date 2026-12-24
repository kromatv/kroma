import { createFileRoute } from '@tanstack/react-router';
import { Container } from '#site/components/container.component';
import { DayByDay } from '#site/components/stats/day-by-day.component';
import { Fleet } from '#site/components/stats/fleet.component';
import { StatsHero } from '#site/components/stats/hero.component';
import { Notes } from '#site/components/stats/notes.component';
import { Numbers } from '#site/components/stats/numbers.component';
import { useStats } from '#site/components/stats/use-stats.hook';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/stats')({
  staticData: { stage: true },
  head: () =>
    seo({
      lang: getLocale(),
      title: m.stats_head_title(),
      description: m.stats_head_description(),
      path: '/stats',
      card: 'stats',
    }),
  component: StatsPage,
});

const PLACEHOLDERS = ['trend', 'numbers', 'fleet'];

function Loading() {
  return (
    <output aria-label={m.stats_loading()} className="flex flex-col gap-14 sm:gap-16">
      {PLACEHOLDERS.map((id) => (
        <div key={id} className="h-64 rounded-2xl bg-wash motion-safe:animate-pulse" />
      ))}
    </output>
  );
}

function StatsPage() {
  const state = useStats();
  return (
    <>
      <StatsHero state={state} />
      <Container>
        <div className="flex flex-col gap-20 pb-20 pt-6 sm:gap-28 sm:pb-28 sm:pt-12">
          {state.kind === 'loading' && <Loading />}
          {state.kind === 'ready' && (
            <>
              <DayByDay stats={state.stats} />
              <Numbers stats={state.stats} />
              <Fleet stats={state.stats} />
            </>
          )}
          <Notes />
        </div>
      </Container>
    </>
  );
}
