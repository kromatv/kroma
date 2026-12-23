import { site } from '@kromatv/site-meta';
import { Button } from '#site/components/button.component';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { Container } from '#site/components/container.component';
import { NowPlaying } from '#site/components/home/now-playing.component';
import { Platforms } from '#site/components/home/platforms.component';
import { Stage } from '#site/components/home/stage.component';
import { PageTitle } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

type Reel = ReturnType<typeof useReel>;

function Words({ words }: Readonly<Pick<Reel, 'words'>>) {
  return (
    <div ref={words} className="flex flex-col items-center pt-10 text-center sm:pt-12">
      <PageTitle>{m.home_hero_title()}</PageTitle>
      <p className="mt-6 max-w-[45rem] text-balance text-lg leading-snug sm:text-xl">
        {m.home_hero_intro()}
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Button to="/download" size="lg">
          {m.home_hero_install()}
        </Button>
        <Button href={site.tvUrl} size="lg" variant="outline" className="bg-bg/70 backdrop-blur-md">
          {m.home_hero_demo()}
        </Button>
      </div>
    </div>
  );
}

/** What KROMA is, in one sentence and one picture. */
export function Hero() {
  const { canvas, words, toggle, isPlaying, ...film } = useReel();

  return (
    <section className="stage-top relative isolate overflow-hidden bg-bg pb-20 sm:pb-28">
      <BeamCanvas canvas={canvas} />
      <Container>
        <Words words={words} />
      </Container>
      <Stage {...film} />
      <Container>
        <NowPlaying isPlaying={isPlaying} scene={film.scene} toggle={toggle} />
      </Container>
      <Platforms />
    </section>
  );
}
