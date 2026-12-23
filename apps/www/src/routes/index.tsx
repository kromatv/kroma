import { createFileRoute } from '@tanstack/react-router';
import { Ending } from '#site/components/home/ending.component';
import { Hero } from '#site/components/home/hero.component';
import { House } from '#site/components/home/house.component';
import { Household } from '#site/components/home/household.component';
import { Library } from '#site/components/home/library.component';
import { Modules } from '#site/components/home/modules.component';
import { OneContainer } from '#site/components/home/one-container.component';
import { Original } from '#site/components/home/original.component';
import { Television } from '#site/components/home/television.component';
import { Yours } from '#site/components/home/yours.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

// The meta description reads the same message the page renders, so the two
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
      <Television />
      <House />
      <Library />
      <Original />
      <Household />
      <OneContainer />
      <Modules />
      <Yours />
      <Ending />
    </>
  );
}
