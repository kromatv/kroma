import type { useReel } from '#site/components/cinema/use-reel.hook';
import { picture } from '#site/lib/pictures';
import { SCENES } from '#site/lib/reel';
import { m } from '#site/paraglide/messages';

type Reel = Omit<ReturnType<typeof useReel>, 'canvas' | 'words' | 'toggle' | 'isPlaying'>;

interface LayerProps {
  id: string;
  isOn: boolean;
}

const fade = ({ isOn }: Pick<LayerProps, 'isOn'>) => (isOn ? 'stage-on' : 'stage-off');

function Plate({ id, isOn }: Readonly<LayerProps>) {
  const isFirst = id === SCENES[0]?.id;
  const large = picture(`stage-${id}`);
  const small = picture(`stage-${id}-small`);
  return (
    <picture>
      <source media="(max-width: 40rem)" srcSet={picture(`stage-tall-${id}`)} />
      <img
        src={large}
        srcSet={`${small} 1400w, ${large} 2400w`}
        sizes="min(100vw, 105rem)"
        alt={isFirst ? m.home_stage_alt() : ''}
        fetchPriority={isFirst ? 'high' : 'low'}
        className={`stage-plate absolute inset-0 size-full ${fade({ isOn })}`}
      />
    </picture>
  );
}

function Menu({ id, isOn }: Readonly<LayerProps>) {
  return (
    <img
      src={picture(`menu-${id}`)}
      alt=""
      className={`absolute inset-0 size-full ${fade({ isOn })}`}
    />
  );
}

function Television({ video, scene, hasStarted }: Readonly<Omit<Reel, 'lamp'>>) {
  return (
    <div
      className={`stage-television absolute overflow-hidden transition-opacity duration-700 ${hasStarted ? '' : 'opacity-0'}`}
    >
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="none"
        aria-label={scene.title}
        className="absolute inset-x-0 top-0 h-[64%] w-full bg-black object-cover"
      >
        <source src="/reel/films-960.mp4" type="video/mp4" media="(max-width: 700px)" />
        <source src="/reel/films-1920.mp4" type='video/mp4; codecs="av01.0.08M.10"' />
        <source src="/reel/films-1440.mp4" type="video/mp4" />
      </video>
      {hasStarted && SCENES.map(({ id }) => <Menu key={id} id={id} isOn={id === scene.id} />)}
    </div>
  );
}

/** Every screen of the house on one stage. The reel plays in
 *  the television, and the light on the stage changes with each film. */
export function Stage({ lamp, ...reel }: Readonly<Reel>) {
  const lit = reel.hasStarted ? SCENES : SCENES.slice(0, 1);
  return (
    <div dir="ltr" className="stage-set relative mx-auto">
      <span ref={lamp} aria-hidden className="absolute left-1/2 top-[34%]" />
      {lit.map(({ id }) => (
        <Plate key={id} id={id} isOn={id === reel.scene.id} />
      ))}
      <Television {...reel} />
    </div>
  );
}
