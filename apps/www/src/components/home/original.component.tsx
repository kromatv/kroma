import { Container } from '#site/components/container.component';
import { Comparison } from '#site/components/home/comparison.component';
import { Lead, Title } from '#site/components/title.component';
import { picture } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

/** The same moment of a film, as a server that converts would send it and as KROMA does. */
export function Original() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <div className="grid items-end gap-6 lg:grid-cols-2 lg:gap-20">
          <Title>{m.home_tour_original_title()}</Title>
          <Lead>{m.home_tour_original_body()}</Lead>
        </div>
        <div className="mt-10 sm:mt-14">
          <Comparison
            name={m.home_original_slide()}
            before={{ src: picture('detail-copy'), label: m.home_original_copy() }}
            after={{
              src: picture('detail-original'),
              label: m.home_original_file(),
              alt: m.home_original_alt(),
            }}
          />
          <p className="mt-4 text-sm text-muted">{m.home_original_note()}</p>
        </div>
      </Container>
    </section>
  );
}
