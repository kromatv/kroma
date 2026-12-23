import { type Direction, Directions } from '@kromatv/spatial-nav';
import { type HWEvent, Platform } from 'react-native';
import { isRemoteKeyUp } from '../keys/tv-remote';

// Both Siri Remote input paths, clickpad and touch-surface swipes, land here:
// they never fire for the same gesture.
const REMOTE: Record<string, Direction> = {
  up: Directions.UP,
  down: Directions.DOWN,
  left: Directions.LEFT,
  right: Directions.RIGHT,
  swipeUp: Directions.UP,
  swipeDown: Directions.DOWN,
  swipeLeft: Directions.LEFT,
  swipeRight: Directions.RIGHT,
};

const HELD: Record<string, Direction> = {
  longUp: Directions.UP,
  longDown: Directions.DOWN,
  longLeft: Directions.LEFT,
  longRight: Directions.RIGHT,
};

const TAP: readonly Direction[] = [Directions.ENTER, Directions.RELEASE];
const NONE: readonly Direction[] = [];

/** The direction a remote event starts or ends holding, if it is one of a hold. */
export const heldDirection = ({ eventType }: HWEvent): Direction | undefined => HELD[eventType];

function okDirections(event: HWEvent): readonly Direction[] {
  if (Platform.OS !== 'android') {
    return TAP;
  }
  return [isRemoteKeyUp(event) ? Directions.RELEASE : Directions.ENTER];
}

/** What a remote event that holds no direction says to the navigator. */
export function directionsOf(event: HWEvent): readonly Direction[] {
  if (event.eventType === 'longSelect') {
    return [event.eventKeyAction === 1 ? Directions.RELEASE : Directions.HOLD];
  }
  if (event.eventType === 'select') {
    return okDirections(event);
  }
  const direction = isRemoteKeyUp(event) ? undefined : REMOTE[event.eventType];
  return direction ? [direction] : NONE;
}
