import type { MessageKey, Translate } from '@kromatv/i18n';
import { type RefObject, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { AudioFilterMode } from '#ui/components/organisms/player/types';
import { type DeviceStore, deviceStore, useDeviceStore } from '#ui/lib/device/device-store';
import { webDocument } from '#ui/lib/dom/dom';

// Volume normalizer for the web player: a Web Audio compressor + make-up gain
// behind the <video>, mirrored by native DSP on TV from the same persisted value.

const KEY = 'kroma.audioFilter';

export const AUDIO_FILTER_KEY: Record<AudioFilterMode, MessageKey> = {
  off: 'player.audioFilterOff',
  standard: 'player.audioFilterStandard',
  night: 'player.audioFilterNight',
  boost: 'player.audioFilterBoost',
};

export function audioFilterLabels(t: Translate): Record<AudioFilterMode, string> {
  return {
    off: t(AUDIO_FILTER_KEY.off),
    standard: t(AUDIO_FILTER_KEY.standard),
    night: t(AUDIO_FILTER_KEY.night),
    boost: t(AUDIO_FILTER_KEY.boost),
  };
}

/** Synchronous, so a native engine can apply the remembered mode at
 * construction, before React state has hydrated. `off` without storage/DOM. */
export function storedAudioFilter(store: DeviceStore | null = deviceStore()): AudioFilterMode {
  try {
    const raw = store?.getItem(KEY) ?? null;
    if (raw === 'standard' || raw === 'night' || raw === 'boost') {
      return raw;
    }
  } catch {
    /* ignore */
  }
  return 'off';
}

interface Graph {
  source: MediaElementAudioSourceNode;
  comp: DynamicsCompressorNode;
  gain: GainNode;
  boost: GainNode;
  limiter: DynamicsCompressorNode;
}

interface FilterDebugHandle {
  // oxlint-disable-next-line no-restricted-globals -- a TYPE reference, erased at build; no value is read.
  ctx: AudioContext;
  graph: Graph;
  mode: AudioFilterMode;
}

// DEV only: the handle hard-references the <video> via `graph.source`; shipping
// it would pin a detached element's decoder buffers, defeating the WeakMap below.
function publishDebugHandle(handle: FilterDebugHandle): void {
  // Cast rather than `vite/client` types: @kromatv/ui is also consumed outside a
  // Vite build (module SDK), where `import.meta.env` is undefined.
  if (!(import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
    return;
  }
  (globalThis as { __kromaAudioFilter?: FilterDebugHandle }).__kromaAudioFilter = handle;
}

function configure(g: Graph, mode: Exclude<AudioFilterMode, 'off'>): void {
  const { comp, gain } = g;
  if (mode === 'boost') {
    // Gain, not compression: the track is quiet rather than uneven, so the
    // compressor is left wide open and only the make-up moves.
    comp.threshold.value = 0;
    comp.knee.value = 0;
    comp.ratio.value = 1;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    gain.gain.value = 1.75;
  } else if (mode === 'standard') {
    comp.threshold.value = -24;
    comp.knee.value = 30;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    gain.gain.value = 1.4;
  } else {
    // Below-unity make-up (0.9) guarantees night is never louder than
    // off/standard: it is the quietest mode by design.
    comp.threshold.value = -28;
    comp.knee.value = 20;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    gain.gain.value = 0.9;
  }
}

// oxlint-disable-next-line no-restricted-globals -- a TYPE reference, erased at build; no value is read.
function build(ctx: AudioContext, el: HTMLMediaElement): Graph {
  const source = ctx.createMediaElementSource(el);
  const comp = ctx.createDynamicsCompressor();
  const gain = ctx.createGain();
  const boost = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;
  comp.connect(gain);
  gain.connect(boost);
  limiter.connect(ctx.destination);
  return { source, comp, gain, boost, limiter };
}

const doNothing = () => {};

/** Audio graph lifetime matches the player controller that owns its video ref. */
export function createAudioFilterOwner() {
  // oxlint-disable-next-line no-restricted-globals -- audited - inside audioCtx(), which returns null when AudioContext is absent; the native engines level audio themselves.
  let sharedCtx: AudioContext | null = null;
  let unlisten = doNothing;
  // oxlint-disable-next-line no-restricted-globals -- audited - inside audioCtx(), which returns null when AudioContext is absent; the native engines level audio themselves.
  function audioCtx(): AudioContext | null {
    // oxlint-disable-next-line no-restricted-globals -- audited - Web Audio is the browser's own leveling path; the native engines do their own (mpv af, Exo DynamicsProcessing, server-side aac-night), and this returns null there.
    if (typeof AudioContext === 'undefined') {
      return null;
    }
    if (!sharedCtx) {
      // oxlint-disable-next-line no-restricted-globals -- audited - inside audioCtx(), which returns null when AudioContext is absent; the native engines level audio themselves.
      sharedCtx = new AudioContext();
      // Hydrating a persisted filter isn't a user gesture, so the context can be
      // born suspended (a suspended context MUTES routed audio); any interaction un-sticks it.
      const resume = () => {
        if (sharedCtx?.state === 'suspended') {
          void sharedCtx.resume();
        }
      };
      const doc = webDocument();
      doc?.addEventListener('pointerdown', resume, true);
      doc?.addEventListener('keydown', resume, true);
      unlisten = () => {
        doc?.removeEventListener('pointerdown', resume, true);
        doc?.removeEventListener('keydown', resume, true);
      };
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume();
    }
    return sharedCtx;
  }

  const graphs = new WeakMap<HTMLMediaElement, Graph>();
  let holds = 0;
  let generation = 0;
  // Once a graph exists the element's audio always flows through it, so "off"
  // becomes a straight source → boost wire rather than a teardown. The boost is
  // the gain on top of the element's own volume; the limiter only sits in the path
  // while it is above unity, so a plain 100% is never coloured by it.
  function wire(el: HTMLMediaElement, mode: AudioFilterMode, boost: number): void {
    if (mode === 'off' && boost === 1 && !graphs.has(el)) {
      return;
    }
    const ctx = audioCtx();
    if (!ctx) {
      return;
    }

    let g = graphs.get(el);
    if (!g) {
      g = build(ctx, el);
      graphs.set(el, g);
    }

    g.source.disconnect();
    if (mode === 'off') {
      g.source.connect(g.boost);
    } else {
      configure(g, mode);
      g.source.connect(g.comp);
    }
    g.boost.gain.value = boost;
    g.boost.disconnect();
    g.boost.connect(boost > 1 ? g.limiter : ctx.destination);
    publishDebugHandle({ ctx, graph: g, mode });
  }

  function retain(): () => void {
    holds += 1;
    generation += 1;
    let released = false;
    return () => {
      if (released) {
        return;
      }
      released = true;
      holds -= 1;
      const releasedAt = ++generation;
      // StrictMode immediately restarts effects on the same video. Defer the
      // teardown so that replay keeps its one permitted MediaElementSource.
      queueMicrotask(() => {
        if (holds > 0 || generation !== releasedAt) {
          return;
        }
        const ctx = sharedCtx;
        sharedCtx = null;
        unlisten();
        const handle = Reflect.get(globalThis, '__kromaAudioFilter');
        if (handle && typeof handle === 'object' && 'ctx' in handle && handle.ctx === ctx) {
          Reflect.deleteProperty(globalThis, '__kromaAudioFilter');
        }
        if (ctx) {
          void ctx.close().catch(() => undefined);
        }
      });
    };
  }
  return { wire, retain };
}

function subscribeNever(): () => void {
  return () => {};
}

function hasAudioContext(): boolean {
  // oxlint-disable-next-line no-restricted-globals -- audited - this IS the capability probe; false on native, where the engines level audio themselves.
  return typeof AudioContext !== 'undefined';
}

function persistAudioFilter(m: AudioFilterMode, store: DeviceStore | null): void {
  try {
    store?.setItem(KEY, m);
  } catch {
    /* ignore */
  }
}

/** `remountKey` must change whenever the parent remounts the <video>, so the
 * graph re-attaches to the fresh element. `boost` is the gain on top of the
 * element's own volume (1 = none): above 1 the web's volume past 100%, below
 * 1 the film made quieter without moving the volume the person set. */
export function useAudioFilter(
  videoRef: RefObject<HTMLVideoElement | null>,
  remountKey: string,
  boost = 1,
): { mode: AudioFilterMode; setMode: (m: AudioFilterMode) => void; supported: boolean } {
  const store = useDeviceStore();
  const [owner] = useState(createAudioFilterOwner);
  useEffect(() => owner.retain(), [owner]);
  const [modeState, setModeState] = useState<AudioFilterMode>('off');
  const supported = useSyncExternalStore(subscribeNever, hasAudioContext, () => false);

  useEffect(() => {
    // oxlint-disable-next-line react-compiler/set-state-in-effect -- storage is read after mount only, so hydration matches 'off'.
    setModeState(storedAudioFilter(store));
  }, [store]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- remountKey tracks the element identity.
  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      owner.wire(v, modeState, boost);
    }
  }, [modeState, boost, remountKey, videoRef, owner]);

  const setMode = useCallback(
    (m: AudioFilterMode) => {
      setModeState(m);
      persistAudioFilter(m, store);
    },
    [store],
  );

  return { mode: modeState, setMode, supported };
}
