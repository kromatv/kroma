import type { ReactNode } from 'react';
import { Container } from '#site/components/container.component';
import { Lead, Title } from '#site/components/title.component';

export interface SectionProps {
  children: ReactNode;
  id?: string;
  title: string;
  lead?: ReactNode;
}

/** A band of a page: its title, what it is about beside it, then what it shows. */
export function Section({ children, id, title, lead }: Readonly<SectionProps>) {
  return (
    <section id={id} className="scroll-mt-20 py-16 sm:py-24">
      <Container>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-20">
          <Title>{title}</Title>
          {lead && <Lead>{lead}</Lead>}
        </div>
        <div className="mt-10 sm:mt-14">{children}</div>
      </Container>
    </section>
  );
}
