// Read off the platform's label, not the pointer alone: a webOS magic remote reports `(pointer:
// fine)`, has no keyboard and emits phantom moves.

import { isTizenRuntime, isWebOsRuntime } from '@kromatv/core';
import { webWindow } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { createContext, useContext, useMemo } from 'react';

export interface TvEnv {
  platform: string;
  mousePointer: boolean;
  physicalKeyboard: boolean;
}

// For a shell its label describes wrongly: a Steam Deck is 'Desktop' and has no keyboard.
export interface TvEnvOverrides {
  pointer?: boolean;
  physicalKeyboard?: boolean;
}

function finePointer(): boolean {
  try {
    // oxlint-disable-next-line no-restricted-globals -- audited - the typeof guard is the point; a TV without matchMedia reports no fine pointer, which is correct.
    return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
  } catch {
    return false;
  }
}

// webOS has two spellings and a bridge (@kromatv/core). An Android TV has only its user agent.
const TV_RUNTIME: Record<string, (ua: string) => boolean> = {
  Tizen: isTizenRuntime,
  webOS: isWebOsRuntime,
  'Android TV': (ua) => /android/i.test(ua),
};

const COMPUTERS = new Set(['Desktop', 'Windows', 'macOS', 'Linux']);

// A Tizen bundle opened in desktop Chrome has no "Tizen" in its user agent.
function onRealTv(platform: string): boolean {
  // A native client has no DOM: without this tvOS reported a keyboard and broke the PIN screen.
  if (!webWindow()) {
    return true;
  }
  const probe = TV_RUNTIME[platform];
  if (!probe) {
    return false;
  }
  try {
    return probe(navigator.userAgent);
  } catch {
    return true; // no navigator: assume the TV, keep the OSK
  }
}

export function computeEnv(platform: string, overrides: TvEnvOverrides = {}): TvEnv {
  const pointer = overrides.pointer ?? finePointer();
  return {
    platform,
    // A magic remote is a fine pointer too, but must not drive pointer moves.
    mousePointer: pointer && COMPUTERS.has(platform),
    physicalKeyboard: overrides.physicalKeyboard ?? !onRealTv(platform),
  };
}

// Through computeEnv, so it cannot drift. An unknown host counts as a television with a remote.
const EnvContext = createContext<TvEnv>(
  computeEnv('TV', { pointer: false, physicalKeyboard: false }),
);

export function EnvProvider({
  platform,
  overrides,
  children,
}: Readonly<{ platform: string; overrides?: TvEnvOverrides; children: ReactNode }>) {
  const value = useMemo(() => computeEnv(platform, overrides), [platform, overrides]);
  return <EnvContext.Provider value={value}>{children}</EnvContext.Provider>;
}

export function useEnv(): TvEnv {
  return useContext(EnvContext);
}
