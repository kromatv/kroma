import { useReel } from '#site/components/cinema/use-reel.hook';
import { Container } from '#site/components/container.component';
import { NowPlaying } from '#site/components/home/now-playing.component';
import { Platforms } from '#site/components/home/platforms.component';
import { TelevisionScene } from '#site/components/television/television-scene.component';
import { m } from '#site/paraglide/messages';

/** KROMA on a television, and everything else it runs on. */
export function Television() {
  const { isShown, isPlaying, toggle, ...reel } = useReel();

  return (
    <section className="overflow-hidden pb-20 sm:pb-28">
      <TelevisionScene {...reel} />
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
