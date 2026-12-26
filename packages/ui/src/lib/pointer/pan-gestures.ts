import {
  PanResponder,
  type PanResponderCallbacks,
  type PanResponderInstance,
  Platform,
} from 'react-native';

/** Takes every touch it is asked about. */
export const claimTouch = () => true;

/** A pan responder that keeps a touch once it has it, so no scroll view around
 *  it takes the touch back. */
export function keptPan(on: PanResponderCallbacks): PanResponderInstance {
  return PanResponder.create({ onPanResponderTerminationRequest: () => false, ...on });
}

/** The responder's handlers where a finger can drag it, null on a television. */
export function panHandlers(pan: PanResponderInstance) {
  return Platform.isTV ? null : pan.panHandlers;
}
