import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { MoodScene } from '#site/components/mood/mood-scene.component';
import { Lead, PanelTitle } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

/** A television whose room gets dark when the film starts. The reader can start and stop it. */
export function Mood() {
  const reel = useReel();
  const { isShown, isPlaying, toggle } = reel;
  const Glyph = isPlaying ? IconPlayerPauseFilled : IconPlayerPlayFilled;

  return (
    <article className="panel lg:col-span-12">
      <div className="relative">
        <MoodScene reel={reel} />
        {isShown && (
          <button
            type="button"
            onClick={toggle}
            className="absolute bottom-5 end-5 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-black/60 px-5 font-semibold backdrop-blur-md transition-colors hover:bg-black/80 sm:bottom-8 sm:end-8"
          >
            <Glyph size={18} aria-hidden />
            {isPlaying ? m.home_hero_pause() : m.home_hero_play()}
          </button>
        )}
      </div>
      <div className="grid gap-3 p-6 sm:p-9 lg:grid-cols-2 lg:gap-16">
        <PanelTitle>{m.home_lights_title()}</PanelTitle>
        <Lead>{m.home_lights_body()}</Lead>
      </div>
    </article>
  );
}
