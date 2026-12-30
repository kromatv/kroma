import type { RefObject } from 'react';
import type { ScrollView, View } from 'react-native';

type WheelHost = RefObject<View | ScrollView | null>;

/** Moves by `delta`, in px, and answers whether it took the wheel: the page gets the one it did
 *  not. */
type WheelTravel = (delta: number) => boolean;

interface WheelTravelOptions {
  enabled?: boolean;
  /** Takes a wheel that turns sideways only, and leaves the page the rest. */
  sideways?: boolean;
}

/** No-op off the web. */
function useWheelTravel(
  _ref: WheelHost,
  _onTravel: WheelTravel,
  _options: Readonly<WheelTravelOptions> = {},
): void {
  // No pointer to listen to.
}

export type { WheelHost, WheelTravel, WheelTravelOptions };
export { useWheelTravel };
