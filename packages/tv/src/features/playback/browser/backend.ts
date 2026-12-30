import type { MediaItem } from '@kromatv/client/media';
import {
  avplayDirectPlayable,
  beyondDecoder,
  type PlaybackCapabilities,
  type PlayEnv,
  selectEngine,
  servedAudioFilter,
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
  tvDirectPlay,
} from '#tv/features/playback/player/engine-choice';
import { HtmlEngine } from '#tv/features/playback/player/html-engine';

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
  useAvplay: boolean;
  avplayDirect: boolean;
  direct: boolean;
  masterAac: boolean;
  masterShaka: boolean;
  playbackMode: 'direct' | 'remux' | 'transcode';
  deviceLabel: string;
  rebuildKey: string;
}

// Safari would load a container it cannot open for ever.
function openable(eng: Engine, { item, fits }: { item: MediaItem; fits: boolean }): Engine {
  const opens = eng !== 'video-direct' || (fits && webviewCanDirectPlay(item));
  return opens ? eng : 'video-remux';
}

/** Resolve the concrete backend decision for an item + environment + user pref. */
export function planEngine(
  item: MediaItem,
  env: PlayEnv,
  pref: EnginePref,
  capabilities?: PlaybackCapabilities,
): EnginePlan {
  const decision = selectEngine(item, env);
  const fits = beyondDecoder(item, capabilities) === null;
  const opensAlone = decision.kind === 'direct' || tvDirectPlay(item, capabilities);
  const eng = openable(resolveEngine(pref, env, opensAlone), { item, fits });
  const useAvplay = eng === 'avplay';
  const avplayDirect = useAvplay && fits && avplayDirectPlayable(item, capabilities);
  const direct = eng === 'video-direct';
  // Shaka wherever it ships; only the `remux` preference keeps hls.js.
  const masterShaka = shakaAvailable() && pref !== 'remux';
  return {
    eng,
    surface: useAvplay ? 'avplay' : 'video',
    useAvplay,
    avplayDirect,
    direct,
    // Safari's HLS decodes AC3 and E-AC3, so its master is copied; Chromium and webOS cannot, and
    // get AAC.
    masterAac: decision.aacMaster,
    masterShaka,
    playbackMode: playbackModeFor({
      useAvplay,
      avplayDirect,
      direct,
      aacMaster: decision.aacMaster,
    }),
    deviceLabel: deviceLabelFor(),
    // Every flag an engine's constructor gets, so it is rebuilt for those and nothing else.
    rebuildKey: [eng, direct, avplayDirect, decision.aacMaster, masterShaka].join(':'),
  };
}

/** Build the concrete backend for a resolved plan. Returns `null` only when the
 * in-page `<video>` surface isn't mounted yet (the caller retries next render); the
 * native-plane engine is always constructed. */
export function createTvEngine({
  plan: { eng, avplayDirect, direct, masterAac, masterShaka },
  rendition: initialRendition,
  dom: { video, nativeHls: forceNativeHls },
  capabilities,
  audioFilter,
  ...rest
}: CreateEngineArgs<EnginePlan>): TvEngine | null {
  const planned = { ...rest, initialRendition };
  if (eng === 'avplay') {
    return new AvplayEngine({ ...planned, capabilities, audioFilter, direct: avplayDirect });
  }
  if (!video) {
    return null;
  }
  return new HtmlEngine({
    ...planned,
    video,
    capabilities,
    direct,
    masterAac,
    masterShaka,
    forceNativeHls,
  });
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
    return isFile ? null : avplayMasterUrl({ ...opening, sound: servedAudioFilter(audioFilter) });
  }
  return plan.direct ? null : pageMasterUrl({ ...opening, isAac: plan.masterAac });
}
