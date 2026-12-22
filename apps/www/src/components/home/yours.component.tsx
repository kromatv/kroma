import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { Lead, Title } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

export function Yours() {
  return (
    <section className="py-24 sm:py-36">
      <Container>
        <Title className="max-w-[16em]">{m.home_yours_title()}</Title>
        <p className="lit mt-10 max-w-[46rem] text-pretty font-display text-[clamp(1.5rem,2.9vw,2.4rem)] font-bold leading-[1.22] tracking-[-0.02em]">
          {m.home_yours_body()}
        </p>
        <div className="mt-14 grid gap-10 sm:grid-cols-2 sm:gap-16 lg:max-w-[56rem]">
          <Lead className="text-base">
            {m.home_yours_stats()}{' '}
            <L to="/stats" className="font-semibold text-text underline-offset-4 hover:underline">
              {m.home_yours_stats_link()}
            </L>
          </Lead>
          <Lead className="text-base">{m.home_yours_import()}</Lead>
        </div>
      </Container>
    </section>
  );
}
