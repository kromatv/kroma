import type { AmbientIntensity } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { useCallback, useState } from 'react';
import { z } from 'zod';
import { type DeviceStore, useDeviceStore } from '#ui/lib/device/device-store';
import type { PlayerController, PlayerFlags } from '../types';

/** The glow around a picture that does not fill the stage: off, or how fast it follows the film. */
export type AmbientMode = AmbientIntensity | 'off';

const Stored = z.enum(['off', 'subtle', 'moderate', 'high', 'intense']);

/** Every choice, in the order the settings list them. */
export const AMBIENT_MODES: readonly AmbientMode[] = Stored.options;

const KEY = 'kroma.ambientLight';
const DEFAULT_MODE: AmbientMode = 'moderate';

const LABEL: Record<AmbientMode, MessageKey> = {
  off: 'player.ambientOff',
  subtle: 'player.ambientSubtle',
  moderate: 'player.ambientModerate',
  high: 'player.ambientHigh',
  intense: 'player.ambientIntense',
};

/** The name a choice goes by in the settings. */
export function ambientLabel(t: Translate, mode: AmbientMode): string {
  return t(LABEL[mode]);
}

function storedMode(store: DeviceStore | null): AmbientMode {
  try {
    return Stored.catch(DEFAULT_MODE).parse(store?.getItem(KEY));
  } catch {
    return DEFAULT_MODE;
  }
}

/** The viewer's choice of glow, and how to change it. */
export interface AmbientLight {
  mode: AmbientMode;
  choose: (mode: AmbientMode) => void;
}

/** The viewer's choice of glow, remembered on this device. */
export function useAmbientLight(): AmbientLight {
  const store = useDeviceStore();
  const [mode, setMode] = useState(() => storedMode(store));
  const choose = useCallback(
    (next: AmbientMode) => {
      setMode(next);
      try {
        store?.setItem(KEY, next);
      } catch {
        /* ignore */
      }
    },
    [store],
  );
  return { mode, choose };
}

/** The glow a player draws, and the setting it offers where there is one. */
export interface PlayerAmbient {
  mode: AmbientMode;
  light?: AmbientLight;
}

/**
 * The viewer's glow where the stage can draw one: a platform that offers it and an
 * in-page `<video>` to read. Off with no setting anywhere else, and off while the
 * picture is in its own window.
 */
export function usePlayerAmbient(
  flags: PlayerFlags,
  controller: Pick<PlayerController, 'surface' | 'pipActive'>,
): PlayerAmbient {
  const light = useAmbientLight();
  if (!flags.ambient || controller.surface !== 'video') {
    return { mode: 'off' };
  }
  return { mode: controller.pipActive ? 'off' : light.mode, light };
}
