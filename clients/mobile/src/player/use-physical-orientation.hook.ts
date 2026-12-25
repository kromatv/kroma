import { Accelerometer } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { screenSide } from '../../modules/screen-turn';
import { type PhysicalOrientation, steadyPosture, systemTurn } from './physical-orientation';

const SAMPLE_INTERVAL_MS = 100;

interface PostureWatch {
  onAvailable: (available: boolean) => void;
  onPosture: (posture: PhysicalOrientation) => void;
}

function watchPosture({ onAvailable, onPosture }: PostureWatch): () => void {
  const read = steadyPosture(systemTurn(screenSide));
  let active = true;
  let subscription: { remove: () => void } | undefined;
  const settle = (available: boolean) => {
    if (!active) {
      return;
    }
    onAvailable(available);
    if (!available) {
      return;
    }
    Accelerometer.setUpdateInterval(SAMPLE_INTERVAL_MS);
    subscription = Accelerometer.addListener((sample) => {
      const posture = active ? read(sample) : null;
      if (posture) {
        onPosture(posture);
      }
    });
  };
  Accelerometer.isAvailableAsync()
    .then(settle)
    .catch(() => settle(false));
  return () => {
    active = false;
    subscription?.remove();
  };
}

/** How the phone is held, though the app keeps its screen upright, as long as the
 * person lets it turn: with the rotation lock on, the posture stays as it was.
 * `available` is null until the phone says whether it can tell. */
export function usePhysicalOrientation({ enabled = true }: { enabled?: boolean } = {}) {
  const [available, setAvailable] = useState(enabled ? null : false);
  const [orientation, setOrientation] = useState<PhysicalOrientation | null>(null);
  useEffect(
    () =>
      enabled ? watchPosture({ onAvailable: setAvailable, onPosture: setOrientation }) : undefined,
    [enabled],
  );
  return { available, orientation };
}
