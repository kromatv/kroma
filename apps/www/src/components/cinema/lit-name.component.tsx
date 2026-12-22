import type { ReactNode } from 'react';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { Container } from '#site/components/container.component';
import { Title } from '#site/components/title.component';

export interface LitNameProps {
  name: ReactNode;
  /** Where the ring is in the name, from its left edge. */
  ringAt: string;
  title: string;
  /** What to press, under the title. */
  action: ReactNode;
  children?: ReactNode;
}

/** The end of a page, as the KROMA intro ends: the beams go back into the ring of the name. */
export function LitName({ name, ringAt, title, action, children }: Readonly<LitNameProps>) {
  const { canvas, lamp, words } = useBeams();
  return (
    <section className="relative isolate overflow-hidden pb-24 pt-36 sm:pb-32 sm:pt-52">
      <BeamCanvas canvas={canvas} className="ending-beams" />
      <Container>
        <div dir="ltr" className="relative mx-auto w-fit">
          {name}
          <span ref={lamp} className="absolute top-1/2" style={{ left: ringAt }} />
        </div>
        <div ref={words} className="mx-auto mt-24 w-fit text-center sm:mt-36">
          <Title>{title}</Title>
          {action}
        </div>
        {children}
      </Container>
    </section>
  );
}
