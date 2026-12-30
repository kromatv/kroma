import { site } from '@kromatv/site-meta';
import type { Ref } from 'react';
import { Button } from '#site/components/button.component';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { Container } from '#site/components/container.component';
import { DevicesScene } from '#site/components/devices/devices-scene.component';
import { NowPlaying } from '#site/components/cinema/now-playing.component';
import { Platforms } from '#site/components/home/platforms.component';
import { Lockup, RING_AT } from '#site/components/lockup.component';
import { m } from '#site/paraglide/messages';

function Name({ lamp }: Readonly<{ lamp: Ref<HTMLSpanElement> }>) {
  return (
    <div dir="ltr" className="relative w-fit">
      <Lockup className="h-[clamp(3.25rem,10.5vw,8.5rem)]" />
      <span ref={lamp} className="absolute top-1/2" style={{ left: RING_AT }} />
    </div>
  );
}

function Words({ words }: Readonly<{ words: Ref<HTMLDivElement> }>) {
  return (
    <div ref={words} className="flex flex-col items-center text-center">
      <h1 className="hero-line">{m.home_hero_title()}</h1>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button to="/download" size="lg">
          {m.home_hero_install()}
        </Button>
        <Button href={site.demoUrl} size="lg" variant="ghost">
          {m.home_hero_demo()}
        </Button>
      </div>
    </div>
  );
}

/** The name of KROMA with the light of its ring, what it is in one line, and all the screens it is
 *  for. */
export function Hero() {
  const { canvas, lamp, words } = useBeams();
  const { isShown, isPlaying, toggle, ...reel } = useReel();
  return (
    <section className="stage-top relative isolate overflow-hidden bg-bg pb-20 sm:pb-28">
      <BeamCanvas canvas={canvas} className="hero-beams" />
      <Container className="relative z-10 flex flex-col items-center gap-8 pt-12 sm:gap-10 sm:pt-16">
        <Name lamp={lamp} />
        <Words words={words} />
      </Container>
      <DevicesScene {...reel} />
      <Container>
        <NowPlaying isShown={isShown} isPlaying={isPlaying} scene={reel.scene} toggle={toggle} />
        <p className="mx-auto mt-10 max-w-[46rem] text-balance text-center text-lg leading-snug sm:mt-14 sm:text-2xl">
          {m.home_hero_intro()}
        </p>
      </Container>
      <Platforms />
    </section>
  );
}
