import { act, cleanup } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, vi } from 'vitest';
import { type CropperState, useCropper } from './index';

/** `cropper` reads the state of the `<Cropper.Root>` a test drew `Probe` in. */
export function cropperProbe() {
  let held: CropperState | null = null;

  afterEach(() => {
    cleanup();
    held = null;
    vi.clearAllMocks();
  });

  function Probe() {
    const state = useCropper();
    useLayoutEffect(() => {
      held = state;
    });
    return null;
  }

  const cropper = (): CropperState => {
    if (!held) {
      throw new Error('no cropper mounted');
    }
    return held;
  };

  return { Probe, cropper };
}

export const settle = () =>
  act(async () => {
    await new Promise((settled) => setTimeout(settled, 0));
  });
