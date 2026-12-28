// @vitest-environment jsdom
import type { SubtitleTrack } from '@kromatv/client/media';
import {
  DownloadedSub,
  type GenerateReq,
  GenerationId,
  type SubCapabilities,
  SubtitleGeneration,
} from '@kromatv/client/subtitles';
import { fakeClient } from '@kromatv/client/test';
import type { SubtitleGenRequest } from '@kromatv/ui';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useTvSubtitles } from '#tv/features/playback/use-tv-subtitles.hook';
import { mediaItem } from '#tv/shared/media.fixtures';

const track = (language: string | null, codec = 'subrip'): SubtitleTrack => ({
  language,
  codec,
  title: null,
  forced: false,
});

const FILM = mediaItem({ id: 'm1', subtitles: [track('eng'), track(null, 'ass')] });

const generated = DownloadedSub.parse({
  id: 'g1',
  language: 'de',
  label: 'Deutsch (IA)',
  provider: 'whisper',
  url: '/g1.vtt',
});

const ALL: SubCapabilities = { transcribe: true, translate: true, delete: true };

interface Server {
  caps?: () => Promise<SubCapabilities>;
  generations?: SubtitleGeneration[];
  beside?: SubtitleTrack[];
}

async function watch({ caps = async () => ALL, generations = [], beside = [] }: Server = {}) {
  const downloaded = vi.fn(async () => [generated]);
  const generate = vi.fn(async (_id: string, _req: GenerateReq) => ({
    genId: GenerationId.parse('n1'),
  }));
  const remove = vi.fn(async () => undefined);
  const cancel = vi.fn(async () => undefined);
  const setSubtitle = vi.fn();
  const client = fakeClient({
    subtitles: {
      capabilities: caps,
      downloaded,
      generate,
      cancel,
      delete: remove,
      generations: async () => generations,
    },
    media: {
      item: async () => ({ ...FILM, subtitles: [...FILM.subtitles, ...beside] }),
      subtitleUrl: (id, index) => `/${id}/${index}.vtt`,
      artwork: { resolve: (url) => `http://nas${url}` },
    },
  });
  const langs = { audio: null, subtitle: null, setAudio: vi.fn(), setSubtitle };
  const { result } = renderHook(() => useTvSubtitles(client, FILM, langs));
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
  downloaded.mockClear();
  return { result, downloaded, generate, remove, cancel, setSubtitle };
}

describe('the subtitles a television offers', () => {
  it('are the ones of the film, then the ones made here', async () => {
    const { result } = await watch();

    expect(result.current.subtitles).toEqual([
      expect.objectContaining({ index: 0, language: 'eng', codec: 'subrip', selectable: true }),
      expect.objectContaining({ index: 1, language: null, codec: 'ass', url: '/m1/1.vtt' }),
      expect.objectContaining({ index: 1000, codec: 'SRT', ai: true, subId: 'g1' }),
    ]);
  });

  it('include a file kept beside the film, whose format is not said', async () => {
    const { result } = await watch({ beside: [track('spa')] });

    expect(result.current.subtitles[2]).toMatchObject({ language: 'spa', codec: 'SUB' });
  });

  it('lose the one that would not load', async () => {
    const { result } = await watch();

    act(() => result.current.markFailed(0));

    expect(result.current.subtitles.map(({ index }) => index)).toEqual([1, 1000]);
  });
});

describe('picking subtitles', () => {
  it('shows them and remembers their language for the next title', async () => {
    const { result, setSubtitle } = await watch();

    act(() => result.current.setActive(0));

    expect(result.current.activeIndex).toBe(0);
    expect(setSubtitle).toHaveBeenCalledExactlyOnceWith('eng');
  });

  it('keeps the preference when the file never said their language', async () => {
    const { result, setSubtitle } = await watch();

    act(() => result.current.setActive(1));

    expect(result.current.activeIndex).toBe(1);
    expect(setSubtitle).not.toHaveBeenCalled();
  });

  it('remembers that they were turned off', async () => {
    const { result, setSubtitle } = await watch();

    act(() => result.current.setActive(null));

    expect(result.current.activeIndex).toBeNull();
    expect(setSubtitle).toHaveBeenCalledExactlyOnceWith('off');
  });
});

type Watched = Awaited<ReturnType<typeof watch>>;

const start = ({ result }: Watched, request: SubtitleGenRequest) =>
  act(async () => result.current.subtitleGen.onStart(request));

describe('making subtitles from a television', () => {
  it('is offered once the server says what it can do', async () => {
    const { result } = await watch();

    expect(result.current.subtitleGen).toMatchObject({
      canCreate: true,
      canDelete: true,
      caps: ALL,
    });
  });

  it('is not offered while the server has not said', async () => {
    const { result } = await watch({ caps: () => Promise.reject(new Error('offline')) });

    expect(result.current.subtitleGen).toMatchObject({ canCreate: false, caps: null });
  });

  it('asks for the words spoken in the film, then reads the list again', async () => {
    const watched = await watch();

    await start(watched, { mode: 'transcribe', lang: 'en', quality: 'accurate' });

    expect(watched.generate).toHaveBeenCalledExactlyOnceWith('m1', {
      mode: 'transcribe',
      lang: 'English',
      spokenLang: 'en',
      quality: 'accurate',
    });
    expect(watched.downloaded).toHaveBeenCalledOnce();
  });

  it.each([
    ['a track of the film', 0, { sourceTrack: 0 }],
    ['one made here', 1000, { sourceSubId: 'g1' }],
  ])('asks for a translation of %s', async (_, sourceIndex, source) => {
    const watched = await watch();

    await start(watched, { mode: 'translate', lang: 'es', sourceIndex });

    expect(watched.generate).toHaveBeenCalledExactlyOnceWith('m1', {
      mode: 'translate',
      lang: 'Español',
      ...source,
    });
  });

  it('asks nothing of a track that is not there', async () => {
    const watched = await watch();

    await start(watched, { mode: 'translate', lang: 'es', sourceIndex: 7 });

    expect(watched.generate).not.toHaveBeenCalled();
  });

  it('leaves the list alone when the server refuses', async () => {
    const watched = await watch();
    watched.generate.mockRejectedValueOnce(new Error('busy'));

    await start(watched, { mode: 'transcribe' });

    expect(watched.generate).toHaveBeenCalledWith(
      'm1',
      expect.objectContaining({ lang: 'Français', quality: 'balanced' }),
    );
    expect(watched.downloaded).not.toHaveBeenCalled();
  });

  it('shows the ones still being made, and can call one off', async () => {
    const running = SubtitleGeneration.parse({
      id: 'n1',
      mode: 'transcribe',
      lang: 'fr',
      stage: 'listening',
      status: 'running',
      progress: 0,
      etaSec: null,
      error: null,
      subId: null,
    });
    const done = { ...running, id: GenerationId.parse('n2'), status: 'done' as const };
    const generations = [running, done];
    const { result, cancel } = await watch({ generations });
    const { pending, onCancel } = result.current.subtitleGen;

    act(() => onCancel('n1'));

    expect(pending).toEqual([running]);
    expect(result.current.subtitleGen.pending).toEqual([]);
    expect(cancel).toHaveBeenCalledExactlyOnceWith('m1', 'n1');
  });

  it('deletes one, then reads the list again', async () => {
    const { result, remove, downloaded } = await watch();

    await act(async () => result.current.subtitleGen.onDelete('g1'));

    expect(remove).toHaveBeenCalledExactlyOnceWith('m1', 'g1');
    expect(downloaded).toHaveBeenCalledOnce();
  });

  it('keeps one the server would not delete', async () => {
    const { result, remove, downloaded } = await watch();
    remove.mockRejectedValueOnce(new Error('offline'));

    await act(async () => result.current.subtitleGen.onDelete('g1'));

    expect(downloaded).not.toHaveBeenCalled();
    expect(result.current.subtitles).toHaveLength(3);
  });
});
