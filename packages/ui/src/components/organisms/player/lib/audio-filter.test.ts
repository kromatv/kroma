// @vitest-environment jsdom

import type { Translate } from '@kromatv/i18n';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '#ui/map-store.fixture';
import { fakeContext, stubAudio, stubAudioContext } from './audio.fixture';
import {
  AUDIO_FILTER_KEY,
  audioFilterLabels,
  createAudioFilterOwner,
  rememberAudioFilter,
  storedAudioFilter,
} from './audio-filter';

const NIGHT = { mode: 'night', boost: 1 } as const;

const t: Translate = (key: string, vars?: unknown) => (vars ? `${key}!` : `<${key}>`);

const video = () => document.createElement('video');

const debugHandle = (): unknown => Reflect.get(globalThis, '__kromaAudioFilter');

beforeEach(() => {
  memoryStorage();
});

describe('AUDIO_FILTER_KEY', () => {
  it('names every mode exactly once', () => {
    expect(Object.keys(AUDIO_FILTER_KEY).sort((a, b) => a.localeCompare(b))).toEqual([
      'boost',
      'night',
      'off',
      'standard',
    ]);
    expect(new Set(Object.values(AUDIO_FILTER_KEY)).size).toBe(4);
  });

  it('resolves every name through the catalog', () => {
    const labels = audioFilterLabels(t);

    expect(labels).toEqual({
      off: '<player.audioFilterOff>',
      standard: '<player.audioFilterStandard>',
      night: '<player.audioFilterNight>',
      boost: '<player.audioFilterBoost>',
    });
  });
});

describe('storedAudioFilter', () => {
  it('is off with nothing stored', () => {
    expect(storedAudioFilter()).toBe('off');
  });

  it('is off where the device keeps nothing', () => {
    expect(storedAudioFilter(null)).toBe('off');
  });

  it.each(['standard', 'night', 'boost'] as const)('reads back %s', (mode) => {
    rememberAudioFilter(mode, globalThis.localStorage);

    expect(storedAudioFilter()).toBe(mode);
  });

  it('ignores a value that is not a mode', () => {
    memoryStorage().set('kroma.audioFilter', 'banana');

    expect(storedAudioFilter()).toBe('off');
  });

  it('survives storage that throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
    });

    expect(storedAudioFilter()).toBe('off');
  });
});

describe('the audio a player owns', () => {
  it('builds nothing for a sound left as it is', () => {
    const { ctx } = stubAudio();

    createAudioFilterOwner().wire(video(), { mode: 'off', boost: 1 });

    expect(ctx.createMediaElementSource).not.toHaveBeenCalled();
  });

  it('leaves the element alone where there is no Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);

    expect(() => createAudioFilterOwner().wire(video(), NIGHT)).not.toThrow();
  });

  it('builds one graph per element, whatever it is asked to play', () => {
    const { ctx, source, boost } = stubAudio();
    const owner = createAudioFilterOwner();
    const element = video();
    owner.wire(element, NIGHT);

    owner.wire(element, { mode: 'off', boost: 1 });

    expect(ctx.createMediaElementSource).toHaveBeenCalledOnce();
    expect(source.connect).toHaveBeenLastCalledWith(boost);
  });

  it('closes its context and its gesture listeners once its player left', async () => {
    const { ctx } = stubAudio();
    const owner = createAudioFilterOwner();
    const release = owner.retain();
    owner.wire(video(), NIGHT);

    release();
    await Promise.resolve();
    document.dispatchEvent(new Event('pointerdown'));

    expect(ctx.close).toHaveBeenCalledOnce();
    expect(ctx.resume).not.toHaveBeenCalled();
  });

  it('keeps its context when it is held again at once', async () => {
    const { ctx } = stubAudio();
    const owner = createAudioFilterOwner();
    const release = owner.retain();
    owner.wire(video(), NIGHT);

    release();
    owner.retain();
    await Promise.resolve();

    expect(ctx.close).not.toHaveBeenCalled();
  });

  it('hands its graph to the developer tools, and takes it back when it closes', async () => {
    const { ctx } = stubAudio();
    const owner = createAudioFilterOwner();
    const release = owner.retain();
    owner.wire(video(), NIGHT);
    const published = debugHandle();

    release();
    await Promise.resolve();

    expect(published).toMatchObject({ ctx, mode: 'night' });
    expect(debugHandle()).toBeUndefined();
  });

  it('hands nothing to the developer tools in production', () => {
    vi.stubGlobal('__kromaAudioFilter', undefined);
    stubAudio();

    createAudioFilterOwner(() => false).wire(video(), NIGHT);

    expect(debugHandle()).toBeUndefined();
  });

  it('does not close or take back what another player opened', async () => {
    const first = fakeContext();
    const second = fakeContext();
    stubAudioContext(first.ctx, second.ctx);
    const left = createAudioFilterOwner();
    const stays = createAudioFilterOwner();
    const release = left.retain();
    stays.retain();
    left.wire(video(), NIGHT);
    stays.wire(video(), NIGHT);

    release();
    await Promise.resolve();

    expect(first.ctx.close).toHaveBeenCalledOnce();
    expect(second.ctx.close).not.toHaveBeenCalled();
    expect(debugHandle()).toMatchObject({ ctx: second.ctx });
  });
});
