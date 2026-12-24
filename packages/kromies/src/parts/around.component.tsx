import { Floats } from '../air/floats.component';
import {
  HEARTS,
  hearts,
  NOTES,
  notes,
  type Path,
  PUFFS,
  puffs,
  QUESTIONS,
  question,
  SPARKLES,
  sparkles,
  STARS,
  stars,
  ZEDS,
  zeds,
} from '../air/paths';
import heart from '../assets/heart.glb?url';
import note from '../assets/note.glb?url';
import mark from '../assets/question.glb?url';
import sparkle from '../assets/sparkle.glb?url';
import star from '../assets/star.glb?url';
import zed from '../assets/zed.glb?url';
import { Model } from './model.component';

/** The heart in the hands, made as small as one in the air. */
const SMALL = 0.38;

interface AirProps {
  src: string;
  count: number;
  path: Path;
}

function Air({ src, ...floats }: Readonly<AirProps>) {
  return (
    <Floats {...floats}>
      <Model src={src} on="ground" />
    </Floats>
  );
}

/** Small hearts that go up on either side of it. */
export const Hearts = () => (
  <Floats count={HEARTS} path={hearts}>
    <group scale={SMALL}>
      <Model src={heart} on="ground" />
    </group>
  </Floats>
);
/** Notes of music. */
export const Notes = () => <Air src={note} count={NOTES} path={notes} />;
/** A question mark over its head. */
export const Question = () => <Air src={mark} count={QUESTIONS} path={question} />;
/** The three letters of someone asleep. */
export const Snooze = () => <Air src={zed} count={ZEDS} path={zeds} />;
/** Lights with four points that come and go. */
export const Sparkles = () => <Air src={sparkle} count={SPARKLES} path={sparkles} />;
/** Stars that go round its head. */
export const Stars = () => <Air src={star} count={STARS} path={stars} />;
/** Puffs of steam from both sides, of someone who is furious. */
export const Steam = () => (
  <Floats count={PUFFS} path={puffs}>
    <mesh>
      <sphereGeometry args={[0.034, 20, 14]} />
      <meshStandardMaterial
        color="#ffffff"
        roughness={1}
        emissive="#ffffff"
        emissiveIntensity={0.2}
      />
    </mesh>
  </Floats>
);
