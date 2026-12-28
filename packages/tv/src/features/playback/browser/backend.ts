import type { MediaItem } from '@kromatv/client/media';
import {
  avplayDirectPlayable,
  type PlaybackCapabilities,
  type PlayEnv,
  selectEngine,
} from '@kromatv/core';
import { webDocument } from '@kromatv/ui/kit';
import type { EnginePref } from '#tv/shared/settings/engine-pref';
import { avplayMasterUrl, pageMasterUrl } from '#tv/features/playback/player/master-url';
import type { CreateEngineArgs, OpeningArgs } from '#tv/features/playback/player/playback-backend';
import { AvplayEngine } from '#tv/features/playback/player/avplay-engine';
import { type Surface, shakaAvailable, type TvEngine } from '#tv/shared/playback/engine';
import {
  deviceLabelFor,
  type Engine,
  playbackModeFor,
  resolveEngine,
  surfaceFor,
  tvDirectPlay,
} from '#tv/features/playback/player/engine-choice';
import { HtmlEngine } from '#tv/features/playback/player/html-engine';
import { MpvEngine } from '#tv/features/playback/player/mpv-engine';

export type { Engine, Surface };

const CONTAINER_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
};

// Safari has no Matroska or AVI demuxer: a forced direct play loads for ever with no error.
function webviewCanDirectPlay(item: MediaItem): boolean {
  const doc = webDocument();
  if (!doc) {
    return true;
  }
  const mime = CONTAINER_MIME[(item.container ?? '').toLowerCase()];
  if (!mime) {
    return false;
  }
  return doc.createElement('video').canPlayType(mime) !== '';
}

/** The resolved backend plan for an item. Pure (no React) so it stays out of
 * the hook body. */
export interface EnginePlan {
  eng: Engine;
  surface: Surface;
  useMpv: boolean;
  useAvplay: boolean;
  avplayDirect: boolean;
  direct: boolean;
  masterAac: boolean;
  masterShaka: boolean;
  playbackMode: 'direct' | 'remux' | 'transcode';
  deviceLabel: string;
  rebuildKey: string;
}

/** Resolve the concrete backend decision for an item + environment + user pref. */
export function planEngine(
  item: MediaItem,
  env: PlayEnv,
  pref: EnginePref,
  capabilities?: PlaybackCapabilities,
): EnginePlan {
  const decision = selectEngine(item, env);
  const autoDirect = decision.kind === 'direct' || tvDirectPlay(item, capabilities);
  let eng = resolveEngine(pref, env, autoDirect);
  // Safari would load a container it cannot open for ever.
  if (eng === 'video-direct' && !webviewCanDirectPlay(item)) {
    eng = 'video-remux';
  }
  const useMpv = eng === 'mpv';
  const useAvplay = eng === 'avplay';
  const avplayDirect = useAvplay && avplayDirectPlayable(item, capabilities);
  const direct = eng === 'video-direct';
  // Shaka wherever it ships; only the `remux` preference keeps hls.js.
  const masterShaka = shakaAvailable() && pref !== 'remux';
  return {
    eng,
    surface: surfaceFor(useMpv, useAvplay),
    useMpv,
    useAvplay,
    avplayDirect,
    direct,
    // Safari's HLS decodes AC3 and E-AC3, so its master is copied; Chromium and webOS cannot, and
    // get AAC.
    masterAac: decision.aacMaster,
    masterShaka,
    playbackMode: playbackModeFor({
      useMpv,
      useAvplay,
      avplayDirect,
      direct,
      aacMaster: decision.aacMaster,
    }),
    deviceLabel: deviceLabelFor(useMpv),
    // Every flag an engine's constructor gets, so it is rebuilt for those and nothing else.
    rebuildKey: [eng, direct, avplayDirect, decision.aacMaster, masterShaka].join(':'),
  };
}

/** Build the concrete backend for a resolved plan. Returns `null` only when the
 * in-page `<video>` surface isn't mounted yet (the caller retries next render); the
 * native-plane engines are always constructed. */
export function createTvEngine({
  plan: { eng, avplayDirect, direct, masterAac, masterShaka },
  rendition: initialRendition,
  dom: { video, nativeHls: forceNativeHls },
  capabilities,
  audioFilter,
  ...rest
}: CreateEngineArgs<EnginePlan>): TvEngine | null {
  const planned = { ...rest, initialRendition };
  if (eng === 'mpv') {
    // mpv opens the original file; a file it cannot open falls back to the master.
    const engine = new MpvEngine({ ...planned, capabilities, audioFilter, direct: true });
    engine.start();
    return engine;
  }
  if (eng === 'avplay') {
    return new AvplayEngine({ ...planned, capabilities, audioFilter, direct: avplayDirect });
  }
  if (!video) {
    return null;
  }
  return new HtmlEngine({ ...planned, video, direct, masterAac, masterShaka, forceNativeHls });
}

/** The master the engine of `plan` opens a title at, or null where it opens the
 * file. */
export function masterUrl({
  plan,
  audioFilter,
  ...opening
}: OpeningArgs<EnginePlan>): string | null {
  if (plan.useAvplay) {
    const isFile = plan.avplayDirect && audioFilter === 'off';
    return isFile ? null : avplayMasterUrl(opening, audioFilter);
  }
  return plan.useMpv || plan.direct ? null : pageMasterUrl({ ...opening, isAac: plan.masterAac });
}
