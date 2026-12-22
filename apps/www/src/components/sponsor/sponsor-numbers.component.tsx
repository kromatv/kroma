import { L } from '#site/components/localized-link';
import { Section } from '#site/components/section.component';
import { SponsorFigures } from '#site/components/sponsor/sponsor-figures.component';
import { useStats } from '#site/components/stats/use-stats.hook';
import { textLink } from '#site/components/text-link';
import { m } from '#site/paraglide/messages';

export function SponsorNumbers() {
  const state = useStats();
  if (state.kind === 'failed') {
    return null;
  }
  return (
    <Section title={m.sponsor_numbers_heading()} lead={m.sponsor_numbers_lead()}>
      <SponsorFigures state={state} />
      <L to="/stats" className={`mt-10 inline-block ${textLink}`}>
        {m.sponsor_numbers_link()}
      </L>
    </Section>
  );
}
