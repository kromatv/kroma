import type { DeviceState } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

/** What a player in a room's call says about its microphone or its camera.
 *  With `settings` the device's settings hold the answer, so it waits for the
 *  person. */
export interface CallNotice {
  said: MessageKey;
  icon: IconName;
  settings?: boolean;
}

type Refusals = Partial<Record<DeviceState, CallNotice>>;

const MIC: Refusals = {
  refused: { said: 'together.mic.refused', icon: 'microphone-off' },
  settings: { said: 'together.mic.settings', icon: 'microphone-off', settings: true },
  missing: { said: 'together.mic.missing', icon: 'microphone-off' },
  busy: { said: 'together.mic.busy', icon: 'microphone-off' },
  insecure: { said: 'together.mic.insecure', icon: 'lock' },
};

const CAMERA: Refusals = {
  refused: { said: 'together.camera.refused', icon: 'video-off' },
  settings: { said: 'together.camera.settings', icon: 'video-off', settings: true },
  missing: { said: 'together.camera.missing', icon: 'video-off' },
  busy: { said: 'together.camera.busy', icon: 'video-off' },
  insecure: { said: 'together.camera.insecure', icon: 'lock' },
  full: { said: 'together.camera.full', icon: 'users' },
};

const HEADPHONES: CallNotice = { said: 'together.mic.headphones', icon: 'headphones' };

const again = (notice: CallNotice | null | undefined): CallNotice | null =>
  notice ? { ...notice } : null;

/** What the player says once the microphone answered `mic`: why it stayed off
 * and where to allow it (PLAY-158), or, when it `suggests` them, that
 * headphones keep the film from reaching the others twice (PLAY-147). Null
 * when it says nothing. Each answer is a new object, so the same words shown
 * again count as said again. */
export function micNotice(
  mic: DeviceState,
  { suggests }: { suggests: boolean },
): CallNotice | null {
  return again(MIC[mic] ?? (mic === 'on' && suggests ? HEADPHONES : null));
}

/** What the player says once the camera answered `camera`: why it stayed off
 * and where to allow it (PLAY-158), or that the room has as many as it takes
 * (PLAY-150). Null when it says nothing. */
export function cameraNotice(camera: DeviceState): CallNotice | null {
  return again(CAMERA[camera]);
}

/** Whether `notice` suggests headphones. */
export function suggestsHeadphones(notice: CallNotice | null): boolean {
  return notice?.said === HEADPHONES.said;
}
