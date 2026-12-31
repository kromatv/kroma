import { createKromaClient } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import { ItemId, ShowId } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  type ClipMode,
  PreviewClipsProvider,
  previewedTitle,
  usePreviewClip,
  usePreviewClips,
} from './preview-clips';

const client = createKromaClient({ baseUrl: 'http://kroma.test' });
type Viewer = ReturnType<typeof viewer> | null;
const film = { item: ItemId.parse('f1') };
const show = { show: ShowId.parse('s1') };
const viewer = (id: string, audioLanguage: string | null = null) => ({
  id: UserId.parse(id),
  audioLanguage,
});

interface Under {
  offered?: boolean;
  kv1?: boolean;
  av1?: boolean;
  first?: ClipMode;
  user?: Viewer;
}

const under = ({ offered = true, kv1 = false, ...props }: Under = {}) => {
  const ada: Viewer = viewer('ada');
  const now = { av1: false, first: 'silent' as const, user: ada, ...props };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <FlagsProvider value={{ previewClips: offered, kv1 }}>
      <PreviewClipsProvider {...now}>{children}</PreviewClipsProvider>
    </FlagsProvider>
  );
  const hook = renderHook(
    () => ({
      film: usePreviewClip(client, film).src,
      show: usePreviewClip(client, show).src,
      none: usePreviewClip(client, null).src,
      clip: usePreviewClip(client, film),
      live: [film, show, null].map((title) => usePreviewClip(client, title).live),
      choice: usePreviewClips(),
    }),
    { wrapper },
  );
  const become = (user: Viewer) => {
    now.user = user;
    hook.rerender();
  };
  return { ...hook, become };
};

const Offered = ({ children }: Readonly<{ children: ReactNode }>) => (
  <FlagsProvider value={{ previewClips: true }}>
    <PreviewClipsProvider user={null} av1={false} first="silent">
      {children}
    </PreviewClipsProvider>
  </FlagsProvider>
);

describe('previewedTitle', () => {
  const id = ItemId.parse('e1');

  it('is the film itself, and the show of an episode', () => {
    const ofFilm = previewedTitle({ id, kind: 'movie', showId: null });
    const ofEpisode = previewedTitle({ id, kind: 'episode', showId: ShowId.parse('s1') });

    expect([ofFilm, ofEpisode]).toEqual([{ item: 'e1' }, { show: 's1' }]);
  });

  it('is nothing for an episode of no show', () => {
    expect(previewedTitle({ id, kind: 'episode', showId: null })).toBeNull();
  });
});

describe('usePreviewClip', () => {
  it('has a clip for a film and for a show, and none for no title', () => {
    const { film: ofFilm, show: ofShow, none } = under().result.current;

    expect([ofFilm, ofShow, none]).toEqual([
      'http://kroma.test/api/items/f1/preview?quiet=true',
      'http://kroma.test/api/shows/s1/preview?quiet=true',
      null,
    ]);
  });

  it('asks for the lighter file on a device that decodes it', () => {
    expect(under({ av1: true }).result.current.film).toBe(
      'http://kroma.test/api/items/f1/preview?av1=true&quiet=true',
    );
  });

  it('asks for it in the language its viewer listens to, and again when that changes', () => {
    const { result, become } = under({ user: viewer('ada', 'fr-FR') });
    const inFrench = result.current.film;

    become(viewer('ada', 'ja'));

    expect([inFrench, result.current.show]).toEqual([
      'http://kroma.test/api/items/f1/preview?audio=fr-FR&quiet=true',
      'http://kroma.test/api/shows/s1/preview?audio=ja&quiet=true',
    ]);
  });

  it('asks for no language while nobody is signed in', () => {
    expect(under({ user: null }).result.current.film).toBe(
      'http://kroma.test/api/items/f1/preview?quiet=true',
    );
  });

  it('has scenes read from the film to play in its place where the server has KV1', () => {
    const { result } = under({ kv1: true, av1: true, user: viewer('ada', 'fr-FR') });

    expect(result.current.live).toEqual([
      'http://kroma.test/api/items/f1/preview/live.m3u8?av1=true&audio=fr-FR&quiet=true',
      'http://kroma.test/api/shows/s1/preview/live.m3u8?av1=true&audio=fr-FR&quiet=true',
      null,
    ]);
  });

  it('has no such scenes without KV1, nor for a profile without clips', () => {
    const { result: withoutKv1 } = under();
    const { result: withoutClips } = under({ kv1: true, first: 'off' });

    expect(withoutKv1.current.live).toEqual([null, null, null]);
    expect(withoutClips.current.live).toEqual([null, null, null]);
  });

  it('waits for the session to open, whose ticket its address carries', async () => {
    const opening = createKromaClient({ baseUrl: 'http://kroma.test' });
    let answer: (session: { token: string; user: null }) => void = vi.fn();
    void opening.session.sharedTokenExchange(
      'account',
      () =>
        new Promise<{ token: string; user: null }>((resolve) => {
          answer = resolve;
        }),
    );
    const { result } = renderHook(() => usePreviewClip(opening, film), { wrapper: Offered });
    const meanwhile = result.current.src;

    opening.session.setSessionMediaTicket('ticket');
    answer({ token: 'bearer', user: null });

    await waitFor(() => expect(result.current.src).toContain('t=ticket'));
    expect(meanwhile).toBeNull();
  });

  it('has none while the server offers none, or with nobody to say so', () => {
    const { result } = under({ offered: false });
    const { result: alone } = renderHook(() => usePreviewClip(client, film));

    expect([result.current.film, alone.current.src]).toEqual([null, null]);
  });
});

describe('usePreviewClips', () => {
  it('starts each profile the way its device does, and finds its choice the next time', () => {
    const { result, become } = under({ first: 'sound' });
    expect(result.current.clip.sound).toBe(true);

    act(() => result.current.choice.choose('off'));

    expect(result.current.film).toBeNull();
    become(viewer('bob'));
    expect(result.current.choice.mode).toBe('sound');
    expect(under().result.current.choice.mode).toBe('off');
  });

  it('is silent once the browser refused the sound, until someone asks for it again', () => {
    const { result } = under({ first: 'sound' });

    act(() => result.current.clip.onSilenced?.());

    expect(result.current.choice).toMatchObject({ mode: 'sound', sound: false });
    act(() => result.current.choice.choose('sound'));
    expect(result.current.clip.sound).toBe(true);
  });

  it('still honours the choice on a device that cannot keep it', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('no storage');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('no storage');
    });
    const { result } = under();
    expect(result.current.choice.mode).toBe('silent');

    act(() => result.current.choice.choose('off'));

    expect(result.current.film).toBeNull();
  });

  it('reads a choice it does not know as none', () => {
    localStorage.setItem('kroma.previews.ada', 'loud');

    expect(under().result.current.choice.mode).toBe('silent');
  });
});
