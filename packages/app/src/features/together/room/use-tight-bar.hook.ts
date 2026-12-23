import { useWindowDimensions } from 'react-native';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { pictureWidth } from '#app/features/together/room/panel-placement';

const ROOMY = 540;

/** Whether the picture of the player around the caller is too narrow for a bar
 *  that holds its title and every button of the room, as on a phone held
 *  upright. The room's panel then holds what the bar leaves out. */
export function useTightBar(): boolean {
  const { open } = useRoomPanel();
  return pictureWidth(useWindowDimensions(), { open }) < ROOMY;
}
