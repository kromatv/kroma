import { createFileRoute } from '@tanstack/react-router';
import { SponsorCosts } from '#site/components/sponsor/sponsor-costs.component';
import { SponsorHelp } from '#site/components/sponsor/sponsor-help.component';
import { SponsorHero } from '#site/components/sponsor/sponsor-hero.component';
import { SponsorNumbers } from '#site/components/sponsor/sponsor-numbers.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/sponsor')({
  staticData: { stage: true },
  head: () =>
    seo({
      lang: getLocale(),
      title: m.sponsor_head_title(),
      description: m.sponsor_head_description(),
      path: '/sponsor',
      card: 'sponsor',
    }),
  component: Sponsor,
});

function Sponsor() {
  return (
    <>
      <SponsorHero />
      <SponsorCosts />
      <SponsorNumbers />
      <SponsorHelp />
    </>
  );
}
