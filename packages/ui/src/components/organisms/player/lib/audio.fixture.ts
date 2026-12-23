import { vi } from 'vitest';

const param = () => ({ value: 0 });

const compressor = () => ({
  threshold: param(),
  knee: param(),
  ratio: param(),
  attack: param(),
  release: param(),
  connect: vi.fn(),
});

const gainNode = () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() });

/** A browser context whose graph is built from known nodes: a graph asks for its filter
 *  pair first and its boost pair second. */
export function fakeContext(state: 'running' | 'suspended' = 'running') {
  const nodes = {
    comp: compressor(),
    limiter: compressor(),
    gain: gainNode(),
    boost: gainNode(),
    source: { connect: vi.fn(), disconnect: vi.fn() },
  };
  const compressors = vi.fn(() => nodes.limiter).mockReturnValueOnce(nodes.comp);
  const gains = vi.fn(() => nodes.boost).mockReturnValueOnce(nodes.gain);
  const ctx = {
    state,
    destination: {},
    resume: vi.fn(),
    close: vi.fn(() => Promise.resolve()),
    createMediaElementSource: vi.fn(() => nodes.source),
    createDynamicsCompressor: compressors,
    createGain: gains,
  };
  return { ctx, ...nodes };
}

/** Stands `contexts` in for the browser's own, one for each `new AudioContext()`. A plain
 *  function, because only one that returns an object honours `new` by handing it back. */
export function stubAudioContext(...contexts: object[]): void {
  const left = [...contexts];
  vi.stubGlobal('AudioContext', function AudioContextStub() {
    return left.shift();
  });
}

/** One fake context, standing in for the browser's. */
export function stubAudio(state?: 'running' | 'suspended') {
  const audio = fakeContext(state);
  stubAudioContext(audio.ctx);
  return audio;
}

export function memoryStorage(): Map<string, string> {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      kept.set(key, value);
    },
  });
  return kept;
}
