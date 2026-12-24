import { useCallNow } from '@kromatv/core/react';
import { CallButton } from '#app/features/together/room/call-button.component';
import { cameraNotice } from '#app/features/together/room/call-notice';
import type { RoomButtonLook } from '#app/features/together/room/room-button-look';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const ICONS = { on: 'video', off: 'video-off' } as const;

/** The camera button of a player in a room's call (PLAY-148): it turns the
 *  person's camera on, and off again at once. From it opens why the camera
 *  stayed off: the device refused it (PLAY-158), or the room has as many as it
 *  takes (PLAY-150). Nothing until the server takes calls in the room, and
 *  nothing on a shell that draws no faces. */
export function RoomCamera({ look }: Readonly<{ look?: RoomButtonLook }>) {
  const { FacePicture } = useAppPlatform();
  const { call, state } = useCallNow();
  if (!call || !state.open || !FacePicture) {
    return null;
  }
  const show = async () => {
    await call.show();
    return cameraNotice(call.snapshot().camera);
  };
  return (
    <CallButton
      label="together.camera.label"
      icons={ICONS}
      look={look}
      state={state.camera}
      turnOn={show}
      turnOff={() => call.hide()}
    />
  );
}
