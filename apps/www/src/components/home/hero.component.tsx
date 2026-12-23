import { site } from '@kromatv/site-meta';
import { Button } from '#site/components/button.component';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { Container } from '#site/components/container.component';
import { NowPlaying } from '#site/components/home/now-playing.component';
import { Platforms } from '#site/components/home/platforms.component';
import { MarqueeScene } from '#site/components/marquee/marquee-scene.component';
import { m } from '#site/paraglide/messages';

type Reel = ReturnType<typeof useReel>;

function Words({ words }: Readonly<Pick<Reel, 'words'>>) {
  return (
    <div ref={words} className="flex flex-col items-center pt-7 text-center sm:pt-9">
      <h1 className="big-title marquee-title">{m.home_hero_title()}</h1>
      <p className="mt-4 max-w-[52rem] text-balance text-lg leading-snug sm:mt-5 sm:text-xl">
        {m.home_hero_intro()}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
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

/** What KROMA is, in one sentence and one scene. */
export function Hero() {
  const { canvas, words, toggle, isPlaying, isShown, ...reel } = useReel();

  return (
    <section className="stage-top relative isolate overflow-hidden bg-bg pb-20 sm:pb-28">
      <BeamCanvas canvas={canvas} />
      <Container>
        <Words words={words} />
      </Container>
      <MarqueeScene {...reel} />
      <Container>
        <NowPlaying isShown={isShown} isPlaying={isPlaying} scene={reel.scene} toggle={toggle} />
      </Container>
      <Platforms />
    </section>
  );
}
