import { IconHeart, IconLockOpen } from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { GiveCard } from '#site/components/sponsor/give-card.component';
import { m } from '#site/paraglide/messages';

function HeroText() {
  return (
    <div className="max-w-xl">
      <p className="mb-3 flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-[0.18em] text-accent-text">
        <IconHeart size={14} stroke={2.25} aria-hidden />
        {m.sponsor_eyebrow()}
      </p>
      <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.05] text-text sm:text-5xl">
        {m.sponsor_title()}
      </h1>
      <p className="mt-4 text-pretty text-lg leading-relaxed text-muted">{m.sponsor_intro()}</p>
      <p className="mt-8 flex items-start gap-3 text-sm leading-relaxed text-muted">
        <IconLockOpen
          size={18}
          stroke={1.75}
          aria-hidden
          className="mt-0.5 shrink-0 text-accent-text"
        />
        {m.sponsor_unlocks()}
      </p>
    </div>
  );
}

export function SponsorHero() {
  return (
    <section className="relative overflow-hidden">
      <div className="glow-amber pointer-events-none absolute inset-x-0 -top-16 h-[560px]" />
      <Container>
        <div className="relative grid items-center gap-12 pb-10 pt-14 sm:pb-14 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-16">
          <HeroText />
          <GiveCard />
        </div>
      </Container>
    </section>
  );
}
