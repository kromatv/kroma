import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestDeepLink = vi.hoisted(() => vi.fn());

vi.mock('react-native', async () => (await import('./linking.fixture')).linkingModule);

import { linkInUrl, startLauncherLinks } from './launcher-links';
import { linking, resetLinking } from './linking.fixture';

beforeEach(() => {
  resetLinking();
  vi.clearAllMocks();
});

describe('reading a launcher URL', () => {
  it('resolves an item link in the movie catalogue', () => {
    expect(linkInUrl('kroma://item/abc123')).toEqual({ type: 'movie', id: 'abc123' });
  });

  it('resolves a show link in the SHOWS catalogue', () => {
    expect(linkInUrl('kroma://show/abc123')).toEqual({ type: 'show', id: 'abc123' });
  });

  it('accepts the scheme in any case', () => {
    // Android's intents do not keep the case.
    expect(linkInUrl('KROMA://ITEM/abc123')).toEqual({ type: 'movie', id: 'abc123' });
    expect(linkInUrl('Kroma://Show/abc123')).toEqual({ type: 'show', id: 'abc123' });
  });

  it('stops the id at a query or a fragment', () => {
    expect(linkInUrl('kroma://item/abc123?from=watchnext')).toMatchObject({ id: 'abc123' });
    expect(linkInUrl('kroma://item/abc123#top')).toMatchObject({ id: 'abc123' });
    expect(linkInUrl('kroma://item/abc123/extra')).toMatchObject({ id: 'abc123' });
  });

  it('decodes a percent-encoded id', () => {
    expect(linkInUrl('kroma://item/abc%2F123')).toMatchObject({ id: 'abc/123' });
  });

  it('keeps the raw id when the encoding is broken', () => {
    // A malformed escape throws in decodeURIComponent.
    expect(linkInUrl('kroma://item/abc%ZZ')).toEqual({ type: 'movie', id: 'abc%ZZ' });
  });

  it('ignores a URL that is not one of ours', () => {
    for (const url of [
      'https://kroma.test/item/abc',
      'kroma://search/dune',
      'kroma://item/',
      'kroma://',
      'not a url',
      '',
    ]) {
      expect(linkInUrl(url)).toBeNull();
    }
  });

  it('ignores no URL at all', () => {
    // `getInitialURL` answers null on a normal launch.
    expect(linkInUrl(null)).toBeNull();
  });
});

describe('forwarding a selection', () => {
  it('handles a tile that COLD-STARTED the app', async () => {
    linking.initial = 'kroma://item/abc123';
    startLauncherLinks(requestDeepLink);
    await vi.waitFor(() =>
      expect(requestDeepLink).toHaveBeenCalledWith({ type: 'movie', id: 'abc123' }),
    );
  });

  it('handles a tile selected while the app was open', () => {
    startLauncherLinks(requestDeepLink);
    linking.handler?.({ url: 'kroma://show/xyz' });
    expect(requestDeepLink).toHaveBeenCalledWith({ type: 'show', id: 'xyz' });
  });

  it('pushes nothing for an ordinary launch', async () => {
    linking.initial = null;
    startLauncherLinks(requestDeepLink);
    await Promise.resolve();
    expect(requestDeepLink).not.toHaveBeenCalled();
  });

  it('survives a platform that cannot say what launched the app', async () => {
    linking.initialFails = true;

    expect(() => startLauncherLinks(requestDeepLink)).not.toThrow();

    await vi.waitFor(() => expect(linking.handler).not.toBeNull());
    expect(requestDeepLink).not.toHaveBeenCalled();
  });

  it('pushes nothing for a URL it does not recognise', () => {
    startLauncherLinks(requestDeepLink);
    linking.handler?.({ url: 'https://example.test/' });
    expect(requestDeepLink).not.toHaveBeenCalled();
  });

  it('keeps listening for a second selection', () => {
    startLauncherLinks(requestDeepLink);
    linking.handler?.({ url: 'kroma://item/one' });
    linking.handler?.({ url: 'kroma://item/two' });
    expect(requestDeepLink).toHaveBeenCalledTimes(2);
  });

  it('stops listening when told to', () => {
    const stop = startLauncherLinks(requestDeepLink);
    stop();
    expect(linking.removed).toBe(1);
    linking.handler?.({ url: 'kroma://item/abc' });
    expect(requestDeepLink).not.toHaveBeenCalled();
  });
});
