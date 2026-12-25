import type { SessionStorage } from '@kromatv/client';
import { createContext } from 'react';
// User-selectable playback engine: a manual override of the automatic
// `selectEngine` decision, persisted per device.

import { isTizenRuntime } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { htmlVideoEngines } from '@kromatv/ui/kit';
import { type ReactivePref, reactivePref } from '#tv/shared/settings/store';
import { useOwned } from '#tv/shared/settings/owned.hook';
import { mpvAvailable, shakaAvailable } from '#tv/shared/playback/engine';
import { vlcAvailable } from '#tv/shared/playback/vlc-plane';

export type EnginePref = 'auto' | 'avplay' | 'webview' | 'shaka' | 'remux' | 'mpv' | 'vlc';

const ALL: readonly EnginePref[] = ['auto', 'avplay', 'webview', 'shaka', 'remux', 'mpv', 'vlc'];

/** The preference and failed-write fallback belong to one television root. */
export function createEnginePref(storage?: SessionStorage | null): ReactivePref<EnginePref> {
  return reactivePref('kroma:engine', ALL, 'auto', storage);
}
const Context = createContext<ReactivePref<EnginePref> | null>(null);
export const EnginePrefProvider = Context.Provider;
export function useEnginePref(): ReactivePref<EnginePref> {
  return useOwned(Context, createEnginePref);
}

/** Engines choosable on THIS platform, always starting with `auto`. An empty
 * list hides the row. */
export function availableEngines(): EnginePref[] {
  const tizen = isTizenRuntime(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  return [
    'auto',
    ...(tizen ? (['avplay'] as const) : []),
    ...(mpvAvailable() ? (['mpv'] as const) : []),
    ...htmlVideoEngines<EnginePref>(tizen ? [] : ['webview']),
    ...htmlVideoEngines<EnginePref>(shakaAvailable() ? ['shaka'] : []),
    'remux',
    ...(vlcAvailable() ? (['vlc'] as const) : []),
  ];
}

/** One line saying what an engine actually does, since its name cannot. */
export const ENGINE_NOTE_KEY: Record<EnginePref, MessageKey> = {
  auto: 'playbackEngine.autoNote',
  avplay: 'playbackEngine.avplayNote',
  webview: 'playbackEngine.webviewNote',
  shaka: 'playbackEngine.shakaNote',
  remux: 'playbackEngine.remuxNote',
  mpv: 'playbackEngine.mpvNote',
  vlc: 'playbackEngine.vlcNote',
};

export const ENGINE_LABEL_KEY: Record<EnginePref, MessageKey> = {
  auto: 'playbackEngine.auto',
  avplay: 'playbackEngine.avplay',
  webview: 'playbackEngine.webview',
  shaka: 'playbackEngine.shaka',
  remux: 'playbackEngine.remux',
  mpv: 'playbackEngine.mpv',
  vlc: 'playbackEngine.vlc',
};
