// @vitest-environment jsdom

import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CLIENT,
  ITEM,
  open,
  player,
  reachReady,
  renderHook,
  resetEngineFixture,
  useFixtureEngine,
} from './engine.fixture';

const FILE = 'file:///film.mp4';
const french = { id: 'fr', language: 'fr', label: 'French' };
const english = { id: 'en', language: 'en', label: 'English' };
const commentary = { id: undefined, language: 'fr', label: 'Commentary' };

beforeEach(resetEngineFixture);

describe('the tracks of a download', () => {
  it('lists them once the file is ready, and again when they change', async () => {
    player().availableAudioTracks = [french];
    const { result } = renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, FILE));
    await reachReady();
    const first = result.current.localAudio;

    act(() =>
      player().emit('availableAudioTracksChange', { availableAudioTracks: [french, english] }),
    );

    expect(first).toEqual([french]);
    expect(result.current.localAudio).toEqual([french, english]);
  });

  it('leaves the list of a stream empty', async () => {
    player().availableAudioTracks = [french];
    const { result } = open();
    await reachReady();

    act(() => player().emit('availableAudioTracksChange', { availableAudioTracks: [french] }));

    expect(result.current.localAudio).toEqual([]);
  });

  it.each([
    ['its id', [french, english]],
    ['its language and label, as on an iPhone', [{ ...french, id: undefined }, commentary]],
  ])('follows a switch made outside the app to a track known by %s', async (_what, tracks) => {
    player().availableAudioTracks = tracks;
    const { result } = renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, FILE));
    await reachReady();

    act(() => player().emit('audioTrackChange', { audioTrack: tracks[1] }));

    expect(result.current.audioIndex).toBe(1);
  });

  it.each([
    ['no track', null],
    ['a track the file does not hold', { id: 'de', language: 'de', label: 'German' }],
  ])('keeps its choice when the player reports %s', async (_what, audioTrack) => {
    player().availableAudioTracks = [french, english];
    const { result } = renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, FILE));
    await reachReady();
    act(() => player().emit('audioTrackChange', { audioTrack: english }));

    act(() => player().emit('audioTrackChange', { audioTrack }));

    expect(result.current.audioIndex).toBe(1);
  });

  it('does not follow the native track of a stream', async () => {
    player().availableAudioTracks = [french, english];
    const { result } = open();
    await reachReady();

    act(() => player().emit('audioTrackChange', { audioTrack: english }));

    expect(result.current.audioIndex).toBe(0);
  });
});
