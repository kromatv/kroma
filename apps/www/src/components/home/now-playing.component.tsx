import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react';
import type { useReel } from '#site/components/cinema/use-reel.hook';
import { m } from '#site/paraglide/messages';

export type NowPlayingProps = Pick<ReturnType<typeof useReel>, 'isPlaying' | 'scene' | 'toggle'>;

/** The film on the stage, who made it, and the button that stops it. */
export function NowPlaying({ isPlaying, scene, toggle }: Readonly<NowPlayingProps>) {
  const Glyph = isPlaying ? IconPlayerPauseFilled : IconPlayerPlayFilled;
  return (
    <div className="flex items-center justify-center gap-2 text-sm text-muted">
      <button
        type="button"
        onClick={toggle}
        aria-label={isPlaying ? m.home_hero_pause() : m.home_hero_play()}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text transition-colors hover:bg-wash"
      >
        <Glyph size={18} aria-hidden />
      </button>
      <p>
        <span className="font-semibold text-text">{scene.title}</span>, {scene.year}.{' '}
        {m.home_hero_credit()}
      </p>
    </div>
  );
}
