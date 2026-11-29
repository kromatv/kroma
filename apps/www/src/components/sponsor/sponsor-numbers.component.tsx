import { IconArrowRight } from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { BandHeading } from '#site/components/home/heading.component';
import { L } from '#site/components/localized-link';
import { SponsorFigures } from '#site/components/sponsor/sponsor-figures.component';
import { useStats } from '#site/components/stats/use-stats.hook';
import { m } from '#site/paraglide/messages';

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

export function SponsorNumbers() {
  const state = useStats();
  if (state.kind === 'failed') {
    return null;
  }
  return (
    <section className="py-12 sm:py-16">
      <Container>
        <NumbersHeading />
        <SponsorFigures state={state} />
      </Container>
    </section>
  );
}
