import type { VideoPlayer } from 'expo-video';
import { stopNativePlayer } from '#mobile/player/engine/shutdown';

export interface ClipView {
  cur: number;
  dur: number;
  buffered: number;
  playing: boolean;
  waiting: boolean;
  failed: boolean;
  endedNonce: number;
}

/** What the clip's handlers read and write between two draws. */
export interface ClipCore {
  active: boolean;
  started: boolean;
  autoplayed: boolean;
  at: number;
  endedNonce: number;
}

export interface ClipRig {
  player: VideoPlayer;
  core: ClipCore;
  show: (patch: Partial<ClipView>) => void;
}

export const openingClip = (): ClipCore => ({
  active: true,
  started: false,
  autoplayed: false,
  at: 0,
  endedNonce: 0,
});

export const openingClipView = (): ClipView => ({
  cur: 0,
  dur: 0,
  buffered: 0,
  playing: false,
  waiting: true,
  failed: false,
  endedNonce: 0,
});

export function patchClip(core: ClipCore, patch: Partial<ClipCore>): void {
  Object.assign(core, patch);
}

export function shutdownClip({ player, core }: Pick<ClipRig, 'player' | 'core'>): void {
  if (core.active) {
    patchClip(core, { active: false });
    stopNativePlayer(player);
  }
}

export function failClip(rig: ClipRig): void {
  if (rig.core.active) {
    shutdownClip(rig);
    rig.show({ failed: true, waiting: false, playing: false });
  }
}
