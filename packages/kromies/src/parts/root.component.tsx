import { type ReactNode, use } from 'react';
import type { KromieName } from '../anatomy/who';
import type { Mood } from '../feeling/moods';
import type { MoveName } from '../move/moves';
import { PlaceContext } from '../stage/place.context';
import { Stage, type StageProps } from '../stage/stage.component';
import { Figure } from './figure.component';

export interface KromieRootProps extends Omit<StageProps, 'children'> {
  /** Defaults to `coco`. */
  who?: KromieName;
  /** Defaults to `joy`. A new mood moves in from the one before it. */
  mood?: Mood;
  /** Defaults to `breathe`. */
  move?: MoveName;
  /** What it wears and what it holds: <Kromie.Cap>, <Kromie.Popcorn>. */
  children?: ReactNode;
}

/** One Kromie. It brings a stage of its own unless it is written in a <Kromie.Stage>, and only
 *  then do `label`, `fallback`, `paused` and `className` mean anything. */
export function Root({ label, fallback, paused, className, ...figure }: Readonly<KromieRootProps>) {
  const placed = use(PlaceContext) !== null;
  if (placed) {
    return <Figure {...figure} />;
  }
  return (
    <Stage label={label} fallback={fallback} paused={paused} className={className}>
      <Figure {...figure} />
    </Stage>
  );
}
