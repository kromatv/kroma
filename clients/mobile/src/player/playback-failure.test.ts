import { KromaApiError } from '@kromatv/client';
import type { Translate } from '@kromatv/i18n';
import { describe, expect, it, vi } from 'vitest';
import {
  diagnosePlaybackFailure,
  nativePlaybackFailure,
  playbackTrouble,
} from './playback-failure';

const translate = ((key: string) => key) as Translate;

describe('explaining playback failures', () => {
  it.each([
    ['The file does not exist', 'missing'],
    ['HTTP 403 Forbidden', 'denied'],
    ['NSURLErrorDomain: network connection was lost', 'network'],
    ['This media format is not supported', 'unsupported'],
    ['AVPlayer failed to load this asset', 'unknown'],
  ])('recognizes %s', (message, kind) => {
    expect(nativePlaybackFailure({ message })).toEqual({ kind, detail: message });
  });

  it('uses the server reason and status for API failures in release builds', () => {
    expect(
      nativePlaybackFailure(
        new KromaApiError(404, 'GET /items/a failed', {
          error: 'media file unavailable (mount offline?)',
        }),
      ),
    ).toEqual({ kind: 'missing', detail: 'media file unavailable (mount offline?)' });
  });

  it.each([
    [500, 'server'],
    [418, 'unknown'],
  ])('reads the cause of an API failure from its status %i', (status, kind) => {
    expect(nativePlaybackFailure(new KromaApiError(status, 'refused')).kind).toBe(kind);
  });

  it.each([
    ['https://user:pass@server.test/stream/a?ticket=secret#token', 'https://server.test/stream/a'],
    ['https://user:pass@', '[URL]'],
  ])('keeps the credentials of %s out of the displayed native detail', (address, shown) => {
    expect(nativePlaybackFailure(new Error(`Failed ${address}`)).detail).toBe(`Failed ${shown}`);
  });

  it('falls back for absent or malformed native errors', () => {
    expect(nativePlaybackFailure(undefined)).toEqual({ kind: 'unknown', detail: undefined });
    expect(nativePlaybackFailure({ message: 42 })).toEqual({ kind: 'unknown', detail: undefined });
  });

  it('reads a terminal stream response to explain the actual server failure', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: 'media file unavailable (mount offline?)' }), {
          status: 404,
        }),
    );
    vi.stubGlobal('fetch', fetch);
    const result = await diagnosePlaybackFailure('https://server.test/master.m3u8?ticket=secret', {
      message: 'AVPlayer failed',
    });
    expect(result).toEqual({ kind: 'missing', detail: 'media file unavailable (mount offline?)' });
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ headers: { Range: 'bytes=0-0' } }),
    );
  });

  it.each([
    [401, 'denied'],
    [503, 'server'],
    [504, 'network'],
  ])('explains HTTP %i even without JSON', async (status, kind) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('upstream failed', { status })),
    );
    expect(
      (await diagnosePlaybackFailure('https://server.test/a', { message: 'Native failure' })).kind,
    ).toBe(kind);
  });

  it('keeps the decoder reason when the server stream is reachable', async () => {
    const cancel = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, body: { cancel } })),
    );
    expect(
      (await diagnosePlaybackFailure('https://server.test/a', { message: 'Unsupported codec' }))
        .kind,
    ).toBe('unsupported');
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('does not probe local files and tolerates an unreachable server', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('offline');
    });
    vi.stubGlobal('fetch', fetch);
    await diagnosePlaybackFailure('file:///movie.mp4', { message: 'No such file' });
    expect(fetch).not.toHaveBeenCalled();
    expect(
      (await diagnosePlaybackFailure('https://server.test/a', { message: 'connection lost' })).kind,
    ).toBe('network');
  });

  it('blames the network when neither the player nor the server says why it stopped', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Network request failed');
      }),
    );

    const failure = await diagnosePlaybackFailure('https://server.test/a', { message: 'Échec' });

    expect(failure).toEqual({ kind: 'network', detail: 'Échec' });
  });

  it.each(['missing', 'denied', 'network', 'unsupported', 'server', 'unknown'] as const)(
    'gives %s a translated explanation, with the raw cause beside it',
    (kind) => {
      const trouble = playbackTrouble({ kind, detail: 'HTTP 500' }, translate);

      expect(trouble.title).toMatch(/^player\./);
      expect(trouble.hint).toMatch(/^player\./);
      expect(trouble.detail).toBe('HTTP 500');
    },
  );

  it('gives each cause an icon of its own', () => {
    const kinds = ['missing', 'denied', 'network', 'unsupported', 'server', 'unknown'] as const;

    const icons = kinds.map((kind) => playbackTrouble({ kind }, translate).icon);

    expect(new Set(icons).size).toBe(kinds.length);
  });

  it('explains a player that gave no reason', () => {
    expect(playbackTrouble(null, translate).title).toBe('player.cantPlay');
  });
});
