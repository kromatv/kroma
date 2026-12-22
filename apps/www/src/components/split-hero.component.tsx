import type { ReactNode } from 'react';
import { Container } from '#site/components/container.component';

/** The top of a page in two halves, side by side from the large breakpoint up. */
export function SplitHero({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <section className="relative overflow-hidden">
      <div className="glow-amber pointer-events-none absolute inset-x-0 -top-16 h-[560px]" />
      <Container>
        <div className="relative grid items-center gap-12 pb-10 pt-14 sm:pb-14 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-16">
          {children}
        </div>
      </Container>
    </section>
  );
}
