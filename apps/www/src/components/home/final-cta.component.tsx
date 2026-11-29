import { site } from '@kromatv/site-meta';
import { IconHeart } from '@tabler/icons-react';
import { Button } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { AccentHeading } from '#site/components/home/heading.component';
import { L } from '#site/components/localized-link';
import { WheelMark } from '#site/components/wheel-mark.component';
import { m } from '#site/paraglide/messages';

function SponsorLink() {
  return (
    <L
      to="/sponsor"
      className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-muted transition-colors hover:text-accent-text"
    >
      <IconHeart size={16} stroke={2} aria-hidden className="text-accent-text" />
      {m.home_final_cta_sponsor()}
    </L>
  );
}

export function FinalCta() {
  return (
    <section className="relative overflow-hidden border-t border-border/70">
      <div className="glow-amber pointer-events-none absolute inset-x-0 bottom-0 h-[420px]" />
      <Container>
        <div className="relative flex flex-col items-center py-24 text-center sm:py-32">
          <WheelMark size={56} className="mb-7" />
          <h2 className="max-w-2xl text-balance font-display text-4xl font-extrabold leading-[1.05] text-text sm:text-5xl">
            <AccentHeading text={m.home_final_cta_heading()} />
          </h2>
          <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-muted">
            {m.home_final_cta_lead()}
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Button to="/download" size="lg">
              {m.home_final_cta_install()}
            </Button>
            <Button href={site.repo} variant="outline" size="lg">
              {m.home_final_cta_code()}
            </Button>
          </div>
          <SponsorLink />
          <p className="mt-6 font-mono text-xs text-dim">{m.home_final_cta_legal()}</p>
        </div>
      </Container>
    </section>
  );
}
