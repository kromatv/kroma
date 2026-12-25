import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { CallMedia, FacePictureProps, PlaybackCapabilities, PlayEnv } from '@kromatv/core';
import type { AudioFilterMode } from '@kromatv/ui';
import { useRequiredContext } from '@kromatv/ui/kit';
import { type ComponentType, createContext, type ReactNode } from 'react';
import type { EnginePref } from '#tv/shared/settings/engine-pref';
import type { EngineListeners, Surface, TvEngine } from '#tv/shared/playback/engine';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';

/** What the shared playback hook reads of a resolved plan; a backend's own plan
 * may carry more for its `createTvEngine`. */
export interface EnginePlan {
  eng: string;
  surface: Surface;
  playbackMode: 'direct' | 'remux' | 'transcode';
  deviceLabel: string;
  rebuildKey: string;
}

/** Everything `createTvEngine` is handed to build an engine for a plan. */
export interface CreateEngineArgs<P extends EnginePlan = EnginePlan> {
  plan: P;
  capabilities?: PlaybackCapabilities;
  client: KromaClient;
  item: MediaItem;
  durationSec: number;
  rendition: number;
  startSec: number;
  audioFilter: AudioFilterMode;
  dom: { video: HTMLVideoElement | null; nativeHls: boolean | undefined };
  listeners: EngineListeners;
}

/** The picture-in-picture calls a surface's video view answers. */
export interface PipHandle {
  startPictureInPicture(): Promise<void>;
  stopPictureInPicture(): Promise<void>;
}

/** What a surface wires its video view to: `attach` is its ref, and `onStop`
 * says whether the film was still playing as the window closed, which is what
 * tells a viewer who expanded it from one who dismissed it. */
export interface PipBinding {
  attach: (view: PipHandle | null) => void;
  onStart: () => void;
  onStop: (playing: boolean) => void;
}

/** What a backend's surface is handed to draw. */
export interface SurfaceProps {
  pb: Playback;
  title: string;
  pip: PipBinding;
}

/** How a shell takes part in a room's call: `media` plays the others' voices,
 * and `Face` draws one of their faces. */
export interface RoomCallParts {
  media: CallMedia;
  Face: ComponentType<FacePictureProps>;
}

/** One shell's playback: how it plans and builds an engine, the surface the
 * engine draws on, whether that surface can hand its picture to the system's
 * picture-in-picture window, and its part in a room's call, on a set that can
 * play voices. */
export interface PlaybackBackend<P extends EnginePlan = EnginePlan> {
  planEngine(
    item: MediaItem,
    env: PlayEnv,
    pref: EnginePref,
    capabilities?: PlaybackCapabilities,
  ): P;
  createTvEngine(args: CreateEngineArgs<P>): TvEngine | null;
  Surface: ComponentType<SurfaceProps>;
  pictureInPicture: (surface: Surface) => boolean;
  call?: RoomCallParts;
}

/** What a shell hands `TvApp` for playback: the player screen and the trailer
 * screen, each already wired to its backend, and loaded however that shell loads
 * it. */
export interface PlaybackPlatform {
  Player: ComponentType;
  Trailer: ComponentType;
}

const PlaybackBackendContext = createContext<PlaybackBackend | null>(null);

/** Puts a shell's backend under the player screen. */
export function PlaybackBackendProvider({
  value,
  children,
}: Readonly<{ value: PlaybackBackend; children: ReactNode }>): ReactNode {
  return <PlaybackBackendContext value={value}>{children}</PlaybackBackendContext>;
}

/** The backend the shell mounted the player with. */
export function usePlaybackBackend(): PlaybackBackend {
  return useRequiredContext(
    PlaybackBackendContext,
    'usePlaybackBackend outside a PlaybackBackendProvider',
  );
}
