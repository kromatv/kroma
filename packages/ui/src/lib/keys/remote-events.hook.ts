import { type HWEvent, useTVEventHandler } from 'react-native';

type Hearing = (handler: (event: HWEvent) => void) => void;

const useTvEvents: Hearing = typeof useTVEventHandler === 'function' ? useTVEventHandler : () => {};

/** Hears every event of a television's remote. Only react-native-tvos has them,
 *  so it is settled once per build and hears nothing anywhere else. */
export function useRemoteEvents(handler: (event: HWEvent) => void): void {
  useTvEvents(handler);
}
