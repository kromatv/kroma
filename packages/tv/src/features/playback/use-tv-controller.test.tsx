import { fakeClient } from '@kromatv/client/test';
import type { AudioTrack } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { I18nProvider } from '@kromatv/ui';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';
import { stillPlayback } from '#tv/features/playback/still-playback.fixture';
import { useTvController } from '#tv/features/playback/use-tv-controller.hook';
import { mediaItem, video } from '#tv/shared/media.fixtures';
import { StubEngine } from '#tv/shared/playback/stub-engine.fixture';

const held = vi.hoisted((): { pb: Playback | null } => ({ pb: null }));
const setAudioLanguage = vi.hoisted(() => vi.fn());

vi.mock('#tv/features/playback/player/use-direct-playback.hook', () => ({
  useDirectPlayback: () => held.pb,
}));
vi.mock('#tv/shared/settings/lang-pref.hook', () => ({
  useLangPrefs: () => ({
    audio: null,
    subtitle: null,
    setAudio: setAudioLanguage,
    setSubtitle: () => undefined,
  }),
}));

const FILM = mediaItem({ id: 'm1' });

const client = fakeClient({
  media: { item: () => new Promise(() => undefined) },
  subtitles: {
    downloaded: async () => [],
    generations: async () => [],
    capabilities: () => new Promise(() => undefined),
  },
});

const track = (index: number, over: Partial<AudioTrack>): AudioTrack => ({
  index,
  codec: 'eac3',
  channels: 6,
  language: null,
  title: null,
  default: false,
  ...over,
});

class PacedEngine extends StubEngine {
  readonly setRate = vi.fn();
  readonly debugRows = () => [{ label: 'Decoder', value: 'hevc' }];
}

const English = ({ children }: Readonly<{ children: ReactNode }>) => (
  <I18nProvider locale="en">{children}</I18nProvider>
);

const EnglishWithKv1 = ({ children }: Readonly<{ children: ReactNode }>) => (
  <FlagsProvider value={{ kv1: true }}>
    <English>{children}</English>
  </FlagsProvider>
);

function control(over: Partial<Playback> = {}, film = FILM, wrapper = English) {
  held.pb = stillPlayback(over);
  const pip = { active: false, toggle: vi.fn() };
  const { result, rerender } = renderHook(() => useTvController(client, film, pip), {
    wrapper,
  });
  const becomes = (next: Partial<Playback>) => {
    held.pb = stillPlayback({ ...over, ...next });
    rerender();
  };
  return { controller: () => result.current.controller, becomes, pip };
}

describe('the controller of a television', () => {
  it('stands where the playback stands', () => {
    const seekTo = vi.fn();

    const { controller, pip } = control({ seekTo, playing: true, seekPreview: 40 });

    expect(controller()).toMatchObject({
      cur: 12,
      dur: 100,
      bufEnd: 20,
      seekPreview: 40,
      playing: true,
      waiting: false,
      ready: true,
      error: null,
      errorHint: null,
      seekTo,
      togglePip: pip.toggle,
    });
  });

  it('leaves the volume, the screen and the quality to the television', () => {
    const { controller } = control();

    expect(controller()).toMatchObject({
      volume: 1,
      muted: false,
      fullscreen: false,
      qualityId: 'auto',
      qualities: [{ id: 'auto', label: 'Auto' }],
    });
  });

  it('names what the picture is beside its quality', () => {
    const { controller } = control(
      {},
      mediaItem({ id: 'm1', video: video({ hdr: true, height: 720, width: 1280 }) }),
    );

    expect(controller().qualities).toEqual([{ id: 'auto', label: 'Auto · HDR' }]);
  });

  it('offers the smaller pictures of a 4K film, and asks for the one picked', () => {
    const setPictureQuality = vi.fn();
    const film = mediaItem({ id: 'm1', video: video({ width: 3840, height: 2160 }) });
    const { controller, becomes } = control({ setPictureQuality }, film);

    act(() => controller().setQuality('1080p'));
    act(() => controller().setQuality('480p'));
    becomes({ pictureQuality: '1080p' });

    expect(controller().qualities.map(({ id }) => id)).toEqual(['auto', '1080p', '720p']);
    expect(setPictureQuality.mock.calls).toEqual([['1080p'], ['auto']]);
    expect(controller().qualityId).toBe('1080p');
  });

  it('says why a title will not play', () => {
    const { controller } = control({
      error: { messageKey: 'player.cantPlay', hintKey: 'player.cantPlayHint' },
    });

    expect(controller().error).toBe('This video will not play');
    expect(controller().errorHint).toMatch(/cannot read its format/);
  });

  it('has no hint for a failure that comes without one', () => {
    const { controller } = control({ error: { messageKey: 'player.cantPlay' } });

    expect(controller().errorHint).toBeNull();
  });

  it('remembers the language of the track that was picked, and its dub', () => {
    const setAudio = vi.fn();
    const { controller } = control({
      setAudio,
      audioTracks: [track(0, { language: 'eng' }), track(1, { language: 'fre', title: 'VFF' })],
    });

    act(() => controller().setAudio(1));

    expect(setAudio).toHaveBeenCalledExactlyOnceWith(1);
    expect(setAudioLanguage).toHaveBeenCalledExactlyOnceWith('fr-FR');
  });

  it('remembers nothing for a track that says no language', () => {
    const setAudio = vi.fn();
    const { controller } = control({ setAudio, audioTracks: [track(0, {})] });

    act(() => controller().setAudio(0));

    expect(setAudio).toHaveBeenCalledExactlyOnceWith(0);
    expect(setAudioLanguage).not.toHaveBeenCalled();
  });

  it('keeps the speed when the engine is built again', () => {
    const first = new PacedEngine();
    const second = new PacedEngine();
    const { controller, becomes } = control({ engineRef: { current: first } });
    act(() => controller().setRate?.(1.5));

    becomes({ engineRef: { current: second }, surfaceNonce: 1 });

    expect(first.setRate).toHaveBeenLastCalledWith(1.5);
    expect(second.setRate).toHaveBeenLastCalledWith(1.5);
    expect(controller().rate).toBe(1.5);
  });

  it('offers the engines this build has, each with what it does', () => {
    const setEngine = vi.fn();
    const { controller } = control({ setEngine });

    act(() => controller().setEngine?.('remux'));
    act(() => controller().setEngine?.('gone'));

    expect(controller().engines?.map((engine) => engine.id)).toContain('remux');
    expect(controller().engines?.every((engine) => engine.label && engine.note)).toBe(true);
    expect(controller().engineId).toBe('auto');
    expect(setEngine).toHaveBeenCalledExactlyOnceWith('remux');
  });

  it('hands the sound filter to an engine that draws on its own plane', () => {
    const setAudioFilter = vi.fn();
    const { controller } = control({
      surface: 'avplay',
      setAudioFilter,
      audioFilterSupported: true,
    });

    act(() => controller().setAudioFilter('night'));

    expect(setAudioFilter.mock.calls).toEqual([['off'], ['night']]);
    expect(controller().audioFilterSupported).toBe(true);
  });

  it('filters the sound of a picture in the page by itself', () => {
    const setAudioFilter = vi.fn();
    const { controller } = control({ setAudioFilter, audioFilterSupported: true });

    act(() => controller().setAudioFilter('night'));

    expect(setAudioFilter).not.toHaveBeenCalled();
    expect(controller().audioFilter).toBe('night');
    expect(controller().audioFilterSupported).toBe(false);
  });

  it('hands the sound filter to the player of the platform with KV1', () => {
    const setAudioFilter = vi.fn();
    const told = { setAudioFilter, audioFilterSupported: true };
    const { controller } = control(told, FILM, EnglishWithKv1);

    act(() => controller().setAudioFilter('night'));

    expect(setAudioFilter.mock.calls).toEqual([['off'], ['night']]);
    expect(controller().audioFilterSupported).toBe(true);
  });

  it('measures the picture as it is now, with what the engine adds', () => {
    const engineRef = { current: new PacedEngine() };
    const { controller, becomes } = control({ engineRef });
    const { getStats } = controller();

    becomes({ surface: 'vlc', cur: 19 });

    expect(controller().getStats).toBe(getStats);
    expect(getStats()).toMatchObject({ mode: 'vlc', buffer: expect.stringContaining('1.0') });
    expect(JSON.stringify(getStats())).toContain('"Decoder"');
  });
});
