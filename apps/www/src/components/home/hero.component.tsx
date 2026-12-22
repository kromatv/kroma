import { site } from '@kromatv/site-meta';
import { Button } from '#site/components/button.component';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { FilmScreen } from '#site/components/cinema/film-screen.component';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { Container } from '#site/components/container.component';
import { PageTitle } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

export function Hero() {
  const { canvas, words, ...reel } = useReel();

  return (
    <section className="stage-top relative isolate overflow-hidden bg-bg pb-16 sm:pb-24">
      <BeamCanvas canvas={canvas} />
      <Container>
        <div ref={words}>
          <PageTitle className="pt-8 sm:pt-10">{m.home_hero_title()}</PageTitle>
          <div className="flex flex-wrap items-center justify-between gap-x-12 gap-y-6 pb-9 pt-6">
            <p className="max-w-[38rem] text-pretty text-lg leading-snug">{m.home_hero_intro()}</p>
            <div className="flex items-center gap-6">
              <Button to="/download" size="lg">
                {m.home_hero_install()}
              </Button>
              <a href={site.repo} className="font-semibold underline-offset-4 hover:underline">
                {m.home_hero_code()}
              </a>
            </div>
          </div>
        </div>
      </Container>
      <FilmScreen {...reel} />
    </section>
  );
}
