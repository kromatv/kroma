import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react';
import type { useReel } from '#site/components/cinema/use-reel.hook';
import { m } from '#site/paraglide/messages';

export type NowPlayingProps = Pick<
  ReturnType<typeof useReel>,
  'isShown' | 'isPlaying' | 'scene' | 'toggle'
>;

function PlayButton({
  isPlaying,
  toggle,
}: Readonly<Pick<NowPlayingProps, 'isPlaying' | 'toggle'>>) {
  const Glyph = isPlaying ? IconPlayerPauseFilled : IconPlayerPlayFilled;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isPlaying ? m.home_hero_pause() : m.home_hero_play()}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text transition-colors hover:bg-wash"
    >
      <Glyph size={18} aria-hidden />
    </button>
  );
}

/** The film on the television, who made it, and the button that stops everything that moves. */
export function NowPlaying({ isShown, scene, ...button }: Readonly<NowPlayingProps>) {
  return (
    <div className="flex min-h-11 items-center justify-center gap-2 text-sm text-muted">
      {isShown && <PlayButton {...button} />}
      <p>
        <span className="font-semibold text-text">{scene.title}</span>, {scene.year}.{' '}
        {m.home_hero_credit()}
      </p>
    </div>
  );
}
