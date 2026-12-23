import { Kromie } from '@kromatv/kromies';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { MathUtils, Vector3 } from 'three';
import { FilmLight } from '#site/components/marquee/film-light.component';
import { GlossyFloor } from '#site/components/marquee/glossy-floor.component';
import { KromieOfTheName, KromiesAtTheSides } from '#site/components/marquee/household.component';
import { Letters } from '#site/components/marquee/letters.component';
import { Television, type TelevisionProps } from '#site/components/marquee/television.component';
import { SceneCanvas } from '#site/components/scene/scene-canvas.component';
import { TIME } from '#site/lib/scene/time';

const FIELD_OF_VIEW = 22;

/** Metres that are always in the picture. */
const WIDE = 3.36;
const TALL = 2.12;

/** How much wider than tall the picture is once there is room beside the letters. */
const ROOMY = 2.2;

const EYES = 1;
const AT = new Vector3(0, 0.83, 0);
const FROM = new Vector3();

/** The camera goes a little to the left and to the right, so that the letters are seen to be
 *  thick. */
function view(aspect: number) {
  const tall = Math.max(TALL, WIDE / aspect);
  const away = tall / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW) / 2);
  const turn = 0.07 * Math.sin(TIME.value * 0.3);
  return { from: FROM.set(away * Math.sin(turn), EYES, away * Math.cos(turn)), at: AT };
}

export interface LiveMarqueeProps extends TelevisionProps {
  /** The colour of the light of the film that is on. */
  light: string;
  /** Called once the television is there. What it gives back is called when it is gone. */
  begin: () => () => void;
  isHeld: boolean;
}

function Scene({ light, begin, ...television }: Readonly<Omit<LiveMarqueeProps, 'isHeld'>>) {
  const isRoomy = useThree(({ size }) => size.width / size.height > ROOMY);
  useEffect(() => begin(), [begin]);
  return (
    <>
      <Kromie.Lights />
      <FilmLight color={light} />
      <Television {...television} />
      <Letters />
      <KromieOfTheName />
      {isRoomy ? <KromiesAtTheSides /> : null}
      <GlossyFloor />
    </>
  );
}

/** The word KROMA in letters as tall as a Kromie, which is its O, before a television that plays
 *  KROMA. */
export function LiveMarquee({ isHeld, ...scene }: Readonly<LiveMarqueeProps>) {
  return (
    <SceneCanvas fieldOfView={FIELD_OF_VIEW} view={view} isHeld={isHeld}>
      <Scene {...scene} />
    </SceneCanvas>
  );
}
