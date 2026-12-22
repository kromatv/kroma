import { createFileRoute } from '@tanstack/react-router';
import { BlogTeaser } from '#site/components/home/blog-teaser.component';
import { Ending } from '#site/components/home/ending.component';
import { EveryScreen } from '#site/components/home/every-screen.component';
import { Hero } from '#site/components/home/hero.component';
import { Modules } from '#site/components/home/modules.component';
import { OneContainer } from '#site/components/home/one-container.component';
import { Tour } from '#site/components/home/tour.component';
import { Yours } from '#site/components/home/yours.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

// The meta description reads the same message the hero renders, so the two
// cannot drift apart.
export const Route = createFileRoute('/')({
  staticData: { stage: true },
  head: () => seo({ lang: getLocale(), path: '/', description: m.home_hero_intro() }),
  component: Home,
});

function Home() {
  return (
    <>
      <Hero />
      <EveryScreen />
      <OneContainer />
      <Tour />
      <Modules />
      <Yours />
      <BlogTeaser />
      <Ending />
    </>
  );
}
