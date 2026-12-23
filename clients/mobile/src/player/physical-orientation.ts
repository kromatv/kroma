import type { AccelerometerMeasurement } from 'expo-sensors';

export type PhysicalOrientation = 'portrait' | 'landscape';

const STABLE_SAMPLES = 3;

export function physicalOrientation({
  x,
  y,
  z,
}: Pick<AccelerometerMeasurement, 'x' | 'y' | 'z'>): PhysicalOrientation | null {
  const horizontal = Math.abs(x);
  const vertical = Math.abs(y);
  const magnitude = Math.hypot(x, y, z);
  if (magnitude < 0.65 || magnitude > 1.35 || Math.abs(z) > 0.82) {
    return null;
  }
  if (horizontal >= 0.65 && horizontal > vertical + 0.18) {
    return 'landscape';
  }
  if (vertical >= 0.65 && vertical > horizontal + 0.18) {
    return 'portrait';
  }
  return null;
}

/** Reads one sample of the accelerometer after another, and answers how the
 * phone is held once three in a row agree on a new posture, null otherwise. */
export function steadyPosture(): (
  sample: Parameters<typeof physicalOrientation>[0],
) => PhysicalOrientation | null {
  let candidate: PhysicalOrientation | null = null;
  let held: PhysicalOrientation | null = null;
  let agreeing = 0;
  return (sample) => {
    const posture = physicalOrientation(sample);
    agreeing = posture === candidate ? agreeing + 1 : 1;
    candidate = posture;
    if (posture === null || posture === held || agreeing < STABLE_SAMPLES) {
      return null;
    }
    held = posture;
    return posture;
  };
}
