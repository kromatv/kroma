import type { ReactNode } from 'react';
import { Container } from '#status/components/container.component';

export interface BandProps {
  title: string;
  lead?: string;
  children: ReactNode;
}

/** A part of the page: its title, what it is about beside it, and what it shows under both. */
export function Band({ title, lead, children }: Readonly<BandProps>) {
  return (
    <section className="py-10 sm:py-14">
      <Container>
        <div className="mb-8 grid items-end gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-16">
          <h2 className="band-title">{title}</h2>
          {lead && <p className="text-pretty text-lg leading-relaxed text-muted">{lead}</p>}
        </div>
        {children}
      </Container>
    </section>
  );
}
