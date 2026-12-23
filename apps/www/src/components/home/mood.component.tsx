import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { Lead, PanelTitle } from '#site/components/title.component';
import { picture } from '#site/lib/pictures';
import { useSeen } from '#site/lib/use-seen.hook';
import { m } from '#site/paraglide/messages';

const FILM_STARTS_AFTER = 1800;

function Room({ isOn }: Readonly<{ isOn: boolean }>) {
  return (
    <>
      <img
        src={picture('room-lit')}
        alt=""
        width={1800}
        height={810}
        loading="lazy"
        className="size-full object-cover object-[12%_50%]"
      />
      <img
        src={picture('room-dim')}
        alt=""
        width={1800}
        height={810}
        loading="lazy"
        className={`room-dim absolute inset-0 size-full object-cover object-[12%_50%] ${isOn ? '' : 'opacity-0'}`}
      />
    </>
  );
}

function useFilm() {
  const { target, isSeen } = useSeen<HTMLElement>();
  const [isPlaying, setIsPlaying] = useState(false);
  useEffect(() => {
    if (!isSeen) {
      return undefined;
    }
    const start = setTimeout(() => setIsPlaying(true), FILM_STARTS_AFTER);
    return () => clearTimeout(start);
  }, [isSeen]);
  return { target, isPlaying, toggle: () => setIsPlaying((isOn) => !isOn) };
}

/** A living room whose lamps go down when the film starts. The reader can start and stop it. */
export function Mood() {
  const { target, isPlaying, toggle } = useFilm();
  const Glyph = isPlaying ? IconPlayerPauseFilled : IconPlayerPlayFilled;

  return (
    <article ref={target} className="panel lg:col-span-12">
      <div className="relative aspect-[4/3] sm:aspect-[1800/810]">
        <Room isOn={isPlaying} />
        <button
          type="button"
          onClick={toggle}
          className="absolute bottom-5 end-5 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-black/60 px-5 font-semibold backdrop-blur-md transition-colors hover:bg-black/80 sm:bottom-8 sm:end-8"
        >
          <Glyph size={18} aria-hidden />
          {isPlaying ? m.home_hero_pause() : m.home_hero_play()}
        </button>
      </div>
      <div className="grid gap-3 p-6 sm:p-9 lg:grid-cols-2 lg:gap-16">
        <PanelTitle>{m.home_lights_title()}</PanelTitle>
        <Lead>{m.home_lights_body()}</Lead>
      </div>
    </article>
  );
}
