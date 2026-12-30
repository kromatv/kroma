import { useDeviceSwitch } from '../device-switch.hook';
import { ONLY_MY_AUDIO } from './audio-choice';

/** The device setting behind {@link keepsOnlyMyAudio}, for a switch. */
export function useOnlyMyAudio() {
  const { isOn: onlyMine, change } = useDeviceSwitch(ONLY_MY_AUDIO);
  return { onlyMine, change };
}
