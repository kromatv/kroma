import type { MessageKey, Translate } from '@kromatv/i18n';
import type { AudioFilterMode } from '#ui/components/organisms/player/types';
import { type DeviceStore, deviceStore } from '#ui/lib/device/device-store';
import { buildGraph, type Graph, routeGraph, type Tone } from './audio-graph';
import { createAudioOutput } from './audio-output';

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

export function rememberAudioFilter(mode: AudioFilterMode, store: DeviceStore | null): void {
  try {
    store?.setItem(KEY, mode);
  } catch {
    /* ignore */
  }
}

const DEBUG_HANDLE = '__kromaAudioFilter';

// DEV only: the handle hard-references the <video> via `graph.source`; shipping
// it would pin a detached element's decoder buffers, defeating the WeakMap below.
function publishDebugHandle(handle: Pick<Tone, 'mode'> & { ctx: object; graph: Graph }): void {
  // Cast rather than `vite/client` types: @kromatv/ui is also consumed outside a
  // Vite build (module SDK), where `import.meta.env` is undefined.
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
    Reflect.set(globalThis, DEBUG_HANDLE, handle);
  }
}

function dropDebugHandle(ctx: object | null): void {
  const handle: unknown = Reflect.get(globalThis, DEBUG_HANDLE);
  if (handle && typeof handle === 'object' && 'ctx' in handle && handle.ctx === ctx) {
    Reflect.deleteProperty(globalThis, DEBUG_HANDLE);
  }
}

function createHold(onLetGo: () => void): () => () => void {
  const holders = new Set<symbol>();
  return () => {
    const holder = Symbol('holder');
    holders.add(holder);
    return () => {
      holders.delete(holder);
      // StrictMode immediately restarts effects on the same video. Defer the
      // teardown so that replay keeps its one permitted MediaElementSource.
      queueMicrotask(() => {
        if (holders.size === 0) {
          onLetGo();
        }
      });
    };
  };
}

/** Audio graph lifetime matches the player controller that owns its video ref. */
export function createAudioFilterOwner() {
  const output = createAudioOutput();
  const graphs = new WeakMap<HTMLMediaElement, Graph>();

  function wire(el: HTMLMediaElement, tone: Tone): void {
    const plain = tone.mode === 'off' && tone.boost === 1;
    if (plain && !graphs.has(el)) {
      return;
    }
    const ctx = output.open();
    if (!ctx) {
      return;
    }
    const graph = graphs.get(el) ?? buildGraph(ctx, ctx.createMediaElementSource(el));
    graphs.set(el, graph);
    routeGraph(graph, tone, ctx.destination);
    publishDebugHandle({ ctx, graph, mode: tone.mode });
  }

  return { wire, retain: createHold(() => dropDebugHandle(output.close())) };
}
