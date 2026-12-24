import { createPortal, useFrame, useLoader } from '@react-three/fiber';
import { type ReactNode, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KROMIES, type KromieName } from '../anatomy/who';
import model from '../assets/body.glb?url';
import type { Mood } from '../feeling/moods';
import { Actor } from '../move/actor';
import { drift, lookAt, type Point } from '../move/gaze';
import type { MoveName } from '../move/moves';
import { CARRYING } from '../move/pose';
import { Body } from '../rig/body';
import { LookContext } from '../skin/look.context';
import { PlaceContext } from '../stage/place.context';
import { useRefit } from '../stage/refit.context';
import { unpacked } from '../stage/unpacked';
import { usePointer } from '../stage/use-pointer.hook';
import { BodyContext } from './body.context';

const LONGEST_FRAME = 0.1;

interface FigureProps {
  who?: KromieName;
  mood?: Mood;
  move?: MoveName;
  children?: ReactNode;
}

function useBody(who: KromieName): Body {
  const { scene } = useLoader(GLTFLoader, model, unpacked);
  const look = use(LookContext);
  const body = useMemo(() => new Body(scene, who, look), [scene, who, look]);
  useEffect(() => () => body.dispose(), [body]);
  return body;
}

function useHeld() {
  const held = useRef(0);
  const hold = useCallback(() => {
    held.current += 1;
    return () => {
      held.current -= 1;
    };
  }, []);
  return { held, hold };
}

function useCarrier(body: Body, actor: Actor) {
  const { held, hold } = useHeld();
  const carrier = useMemo(
    () => ({ hold, ground: body.figure, color: body.color, seconds: () => actor.seconds }),
    [hold, body, actor],
  );
  return { held, carrier };
}

export function Figure({
  who = 'coco',
  mood = 'joy',
  move = 'breathe',
  children,
}: Readonly<FigureProps>) {
  const body = useBody(who);
  const place = use(PlaceContext) ?? 0;
  const [actor] = useState(() => new Actor(mood, move, KROMIES[who].since));
  const pointer = usePointer();
  const gaze = useRef<Point>([0, 0]);
  const { held, carrier } = useCarrier(body, actor);
  useRefit();

  useEffect(() => actor.play(mood, move), [actor, mood, move]);
  useFrame((_, elapsed) => {
    const seconds = Math.min(elapsed, LONGEST_FRAME);
    gaze.current = drift(gaze.current, pointer.current, seconds);
    const { pose, feeling } = lookAt(actor.step(seconds), gaze.current);
    const aims = held.current > 0 ? { ...pose.aims, ...CARRYING } : pose.aims;
    body.show({ pose: { ...pose, aims }, feeling }, seconds);
  });

  return (
    <group position-x={place}>
      <primitive object={body.figure} />
      <BodyContext value={carrier}>{createPortal(children, body.head)}</BodyContext>
    </group>
  );
}
