import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react';
import posterSmall from '#site/assets/reel/poster-small.webp?url';
import poster from '#site/assets/reel/poster.webp?url';
import { FilmTimeline } from '#site/components/cinema/film-timeline.component';
import type { useReel } from '#site/components/cinema/use-reel.hook';
import { m } from '#site/paraglide/messages';

export type FilmScreenProps = Omit<ReturnType<typeof useReel>, 'canvas' | 'words'>;

type FilmProps = Pick<FilmScreenProps, 'video' | 'isPlaying' | 'scene'>;

function Film({ video, isPlaying, scene }: Readonly<FilmProps>) {
  return (
    <>
      <img
        src={poster}
        srcSet={`${posterSmall} 960w, ${poster} 1920w`}
        sizes="100vw"
        alt=""
        width={1920}
        height={804}
        fetchPriority="high"
        className="aspect-[4/5] w-full object-cover sm:aspect-[1920/804]"
      />
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="none"
        aria-label={scene.title}
        className={`absolute inset-0 size-full object-cover transition-opacity duration-700 ${isPlaying ? '' : 'opacity-0'}`}
      >
        <source src="/reel/films-960.mp4" type="video/mp4" media="(max-width: 700px)" />
        <source src="/reel/films-1920.mp4" type='video/mp4; codecs="av01.0.08M.10"' />
        <source src="/reel/films-1440.mp4" type="video/mp4" />
      </video>
    </>
  );
}

type ControlsProps = Omit<FilmScreenProps, 'video' | 'lamp'>;

function Controls({ bar, isPlaying, scene, toggle, seek }: Readonly<ControlsProps>) {
  const Glyph = isPlaying ? IconPlayerPauseFilled : IconPlayerPlayFilled;
  return (
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-4 pb-2 pt-24 sm:px-7 sm:pb-3">
      <div className="flex items-baseline justify-between gap-6">
        <p className="font-display text-2xl font-bold tracking-tight">{scene.title}</p>
        <p className="text-sm text-white/70 max-sm:hidden">{m.home_hero_credit()}</p>
      </div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={toggle}
          aria-label={isPlaying ? m.home_hero_pause() : m.home_hero_play()}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-start"
        >
          <Glyph size={24} aria-hidden />
        </button>
        <FilmTimeline barRef={bar} current={scene.id} onSeek={seek} />
      </div>
    </div>
  );
}

/** The screen on the wall: the reel in the frame of the KROMA player. */
export function FilmScreen({ video, lamp, ...controls }: Readonly<FilmScreenProps>) {
  return (
    <div className="stage-screen relative mx-auto overflow-hidden bg-black sm:rounded-xl">
      <span ref={lamp} aria-hidden className="absolute left-1/2 top-[10%]" />
      <Film video={video} isPlaying={controls.isPlaying} scene={controls.scene} />
      <Controls {...controls} />
    </div>
  );
}
