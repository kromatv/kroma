// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  H,
  installHarness,
  movie,
  settle,
  t,
  useWebSubtitles,
} from '#web/features/playback/subtitles/use-web-subtitles.fixture';

installHarness();

const ENGLISH = { index: 0, language: 'eng', codec: 'subrip', url: '/0.vtt' };

async function opened(...subs: Parameters<typeof movie>[0]) {
  const item = movie(subs);
  const { result } = renderHook(() => useWebSubtitles(item, t));
  await settle();
  return result;
}

async function later(run: () => void) {
  act(run);
  await settle();
}

describe('useWebSubtitles generation lifecycle', () => {
  it('onComplete selects the freshly produced track', async () => {
    const result = await opened(ENGLISH);

    H.downloadedSubtitles.mockResolvedValue([
      { id: 'dA', language: 'fr', url: '/a.vtt' },
      { id: 'dB', language: 'de', url: '/b.vtt' },
    ]);
    await later(() => H.lastGenOpts?.onComplete('dB'));
    expect(result.current.activeIndex).toBe(1001); // 1000 + index of 'dB'
  });

  it('onDelete removes the track, shifts the active index and calls the API', async () => {
    H.downloadedSubtitles.mockResolvedValue([
      { id: 'd1', language: 'fr', url: '/1.vtt' },
      { id: 'd2', language: 'de', url: '/2.vtt' },
    ]);
    const result = await opened();

    act(() => result.current.setActive(1001)); // the 'd2' track
    act(() => result.current.subtitleGen.onDelete('d1'));
    expect(result.current.activeIndex).toBe(1000);
    expect(H.deleteSubtitle).toHaveBeenCalledWith('movie-1', 'd1');
  });

  it('cancels a running generation by the id the panel showed', async () => {
    const result = await opened();

    act(() => result.current.subtitleGen.onCancel('g1'));

    expect(H.cancel).toHaveBeenCalledWith('g1');
  });

  it('reports canCreate from caps and dispatches transcribe/translate requests', async () => {
    H.subtitleCapabilities.mockResolvedValue({ transcribe: true, translate: true });
    const result = await opened(ENGLISH);

    expect(result.current.subtitleGen.canCreate).toBe(true);

    act(() => result.current.subtitleGen.onStart({ mode: 'transcribe', lang: 'fr' }));
    expect(H.generateSubtitle).toHaveBeenCalledWith('movie-1', {
      mode: 'transcribe',
      lang: 'Français',
      spokenLang: 'fr',
      quality: 'balanced',
    });

    act(() =>
      result.current.subtitleGen.onStart({ mode: 'translate', lang: 'en', sourceIndex: 0 }),
    );
    expect(H.generateSubtitle).toHaveBeenCalledWith('movie-1', {
      mode: 'translate',
      lang: 'English',
      sourceTrack: 0,
    });
  });

  it('refreshes the track list and the queue once a generation is accepted', async () => {
    const result = await opened(ENGLISH);

    H.downloadedSubtitles.mockResolvedValue([{ id: 'dz', language: 'fr', url: '/z.vtt' }]);
    await later(() => result.current.subtitleGen.onStart({ mode: 'transcribe', lang: 'fr' }));
    expect(H.refresh).toHaveBeenCalled();
    expect(result.current.subtitles.at(-1)).toMatchObject({ index: 1000, subId: 'dz' });
  });

  it('translates a downloaded track by its id rather than its stream index', async () => {
    H.downloadedSubtitles.mockResolvedValue([{ id: 'd1', language: 'fr', url: '/1.vtt' }]);
    const result = await opened();

    act(() =>
      result.current.subtitleGen.onStart({ mode: 'translate', lang: 'en', sourceIndex: 1000 }),
    );
    expect(H.generateSubtitle).toHaveBeenCalledWith('movie-1', {
      mode: 'translate',
      lang: 'English',
      sourceSubId: 'd1',
    });
  });

  it('falls back to the first offered language for one it does not know', async () => {
    const result = await opened();
    act(() => result.current.subtitleGen.onStart({ mode: 'transcribe', lang: 'zz' }));
    expect(H.generateSubtitle).toHaveBeenCalledWith(
      'movie-1',
      expect.objectContaining({ lang: 'Français', spokenLang: 'fr' }),
    );
  });

  it('dispatches nothing for a translate whose source track has no url', async () => {
    const result = await opened({ index: 0, language: 'fra', codec: 'PGS', url: null });
    act(() =>
      result.current.subtitleGen.onStart({ mode: 'translate', lang: 'en', sourceIndex: 0 }),
    );
    expect(H.generateSubtitle).not.toHaveBeenCalled();
  });

  it('survives a generation request the server rejects', async () => {
    H.generateSubtitle.mockRejectedValue(new Error('no whisper module'));
    const result = await opened(ENGLISH);

    await later(() => {
      result.current.subtitleGen.onStart({ mode: 'transcribe', lang: 'fr' });
      result.current.subtitleGen.onStart({ mode: 'translate', lang: 'en', sourceIndex: 0 });
    });
    expect(H.generateSubtitle).toHaveBeenCalledTimes(2);
    expect(result.current.activeIndex).toBeNull();
  });

  it('survives a track list that cannot be re-read after a generation', async () => {
    const result = await opened(ENGLISH);

    H.downloadedSubtitles.mockRejectedValue(new Error('offline'));
    await later(() => result.current.subtitleGen.onStart({ mode: 'transcribe', lang: 'fr' }));
    expect(result.current.subtitles).toHaveLength(1);
  });

  it('offers only the unfinished generations as pending', async () => {
    H.generations = [
      { id: 'g1', status: 'running' },
      { id: 'g2', status: 'done' },
    ];
    const result = await opened();
    expect(result.current.subtitleGen.pending).toEqual([{ id: 'g1', status: 'running' }]);
  });
});

describe('useWebSubtitles resilience', () => {
  it('keeps the embedded tracks when the catalogue cannot answer', async () => {
    H.downloadedSubtitles.mockRejectedValue(new Error('offline'));
    H.subtitleCapabilities.mockRejectedValue(new Error('offline'));
    const result = await opened(ENGLISH);
    expect(result.current.subtitles).toHaveLength(1);
    expect(result.current.subtitleGen.canCreate).toBe(false);
  });

  it('keeps a downloaded track playable when the art resolver declines its url', async () => {
    H.resolveArt.mockReturnValue(null);
    H.downloadedSubtitles.mockResolvedValue([{ id: 'd1', language: 'fr', url: '/raw.vtt' }]);
    const result = await opened();
    expect(result.current.subtitles[0]?.url).toBe('/raw.vtt');
  });

  it('leaves subtitles off when no track speaks the preferred language', async () => {
    H.user = { subtitleLanguage: 'de' };
    const result = await opened(ENGLISH);
    expect(result.current.activeIndex).toBeNull();
  });

  it('leaves the selection alone when the finished generation is not in the list', async () => {
    const result = await opened();
    H.downloadedSubtitles.mockResolvedValue([{ id: 'other', language: 'fr', url: '/o.vtt' }]);
    await later(() => H.lastGenOpts?.onComplete('missing'));
    expect(result.current.activeIndex).toBeNull();
  });

  it('survives a completion whose refresh fails', async () => {
    const result = await opened();
    H.downloadedSubtitles.mockRejectedValue(new Error('offline'));
    await later(() => H.lastGenOpts?.onComplete('d1'));
    expect(result.current.activeIndex).toBeNull();
  });
});
