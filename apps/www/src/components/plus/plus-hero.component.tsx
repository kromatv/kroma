import { IconLockOpen } from '@tabler/icons-react';
import { Button } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { PlusMap } from '#site/components/plus/plus-map.component';
import { m } from '#site/paraglide/messages';

function HeroText() {
  return (
    <div className="max-w-xl">
      <p
        dir="ltr"
        className="mb-3 w-fit font-sans text-xs font-bold uppercase tracking-[0.18em] text-accent-text"
      >
        KROMA+
      </p>
      <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.05] text-text sm:text-5xl">
        {m.plus_title()}
      </h1>
      <p className="mt-4 text-pretty text-lg leading-relaxed text-muted">{m.plus_intro()}</p>
      <div className="mt-8">
        <Button href="#plans">{m.plus_action()}</Button>
      </div>
      <p className="mt-6 flex items-start gap-3 text-sm leading-relaxed text-muted">
        <IconLockOpen
          size={18}
          stroke={1.75}
          aria-hidden
          className="mt-0.5 shrink-0 text-accent-text"
        />
        {m.plus_free_note()}
      </p>
    </div>
  );
}

export function PlusHero() {
  return (
    <section className="relative overflow-hidden">
      <div className="glow-amber pointer-events-none absolute inset-x-0 -top-16 h-[560px]" />
      <Container>
        <div className="relative grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-16">
          <HeroText />
          <PlusMap />
        </div>
      </Container>
    </section>
  );
}
