import type { MicState } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

/** What a player in a room's call says about its microphone. With `settings`
 *  the device's settings hold the answer, so it waits for the person. */
export interface MicNotice {
  said: MessageKey;
  icon: IconName;
  settings?: boolean;
}

const REFUSALS: Partial<Record<MicState, MicNotice>> = {
  refused: { said: 'together.mic.refused', icon: 'microphone-off' },
  settings: { said: 'together.mic.settings', icon: 'microphone-off', settings: true },
  missing: { said: 'together.mic.missing', icon: 'microphone-off' },
  insecure: { said: 'together.mic.insecure', icon: 'lock' },
};

const HEADPHONES: MicNotice = { said: 'together.mic.headphones', icon: 'headphones' };

/** What the player says once the microphone answered `mic`: why it stayed off
 * and where to allow it (PLAY-158), or, when it `suggests` them, that
 * headphones keep the film from reaching the others twice (PLAY-147). Null
 * when it says nothing. Each answer is a new object, so the same words shown
 * again count as said again. */
export function micNotice(mic: MicState, { suggests }: { suggests: boolean }): MicNotice | null {
  const said = REFUSALS[mic] ?? (mic === 'on' && suggests ? HEADPHONES : null);
  return said && { ...said };
}

/** Whether `notice` suggests headphones. */
export function suggestsHeadphones(notice: MicNotice | null): boolean {
  return notice?.said === HEADPHONES.said;
}
