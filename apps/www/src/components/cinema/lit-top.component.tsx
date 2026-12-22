import type { ReactNode } from 'react';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { Container } from '#site/components/container.component';
import { Lead, PageTitle } from '#site/components/title.component';

export interface LitTopProps {
  title: string;
  lead: ReactNode;
  children?: ReactNode;
}

/** The top of a page in the dark room, with the beams of the KROMA intro coming from beside its name. */
export function LitTop({ title, lead, children }: Readonly<LitTopProps>) {
  const { canvas, lamp, words } = useBeams();
  return (
    <header className="stage-top relative isolate overflow-hidden">
      <BeamCanvas canvas={canvas} />
      <Container className="relative pb-16 pt-14 sm:pb-24 sm:pt-28">
        <div ref={words} className="max-w-[48rem]">
          <PageTitle>{title}</PageTitle>
          <Lead className="mt-6 max-w-[40rem] text-text sm:mt-8 sm:text-xl">{lead}</Lead>
          {children}
        </div>
        <span ref={lamp} className="absolute end-[10%] top-[16%] sm:end-[16%] sm:top-[56%]" />
      </Container>
    </header>
  );
}
