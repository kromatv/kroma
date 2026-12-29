import type { KromaClient } from '@kromatv/client';
import type { FlagValues } from '@kromatv/client/flags';
import type { CardSection, SectionItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { SHAPED_LAYOUTS } from '@kromatv/core';
import { FlagsProvider } from '@kromatv/core/react';
import { act, render } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { LauncherProvider } from '#tv/shared/launcher/launcher';
import { RecommendProvider, useRecommend } from '#tv/shared/providers/recommend';
import { mediaCard, show } from '#tv/shared/media.fixtures';

const session = vi.hoisted((): { client: KromaClient | null; user: { id: string } } => ({
  client: null,
  user: { id: 'u1' },
}));

vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: session.user, ready: true }),
}));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ client: session.client }),
}));

const SILO: SectionItem = { type: 'show', show: show({ id: 's1', title: 'Silo' }) };

const section = (id: string, layout: CardSection['layout']): CardSection => ({
  id,
  title: id,
  layout,
  notes: {},
  arrivals: {},
  items: [SILO],
});

const FILMS: CardSection = {
  ...section('recent', 'hero'),
  items: [{ type: 'movie', item: mediaCard({ id: 'm1', title: 'Dune', addedAt: '2026-01-01' }) }],
};

const noop = () => undefined;

let seen: ReturnType<typeof useRecommend>;

function Capture() {
  const current = useRecommend();
  useEffect(() => {
    seen = current;
  });
  return null;
}

interface Asked {
  first?: (top: CardSection) => void;
}

type Answer = (asked?: Asked) => Promise<CardSection[]>;

async function boot(
  home: CardSection[] | Answer,
  pick: () => Promise<SectionItem | null> = async () => null,
  flags: FlagValues = {},
) {
  const answer: Answer = Array.isArray(home) ? async () => home : home;
  const asked = { homeCards: vi.fn(answer), featured: vi.fn(pick) };
  session.client = fakeClient({ media: { ...asked, artwork: { backdropFor: () => null } } });
  const launcher = {
    setContinueWatching: vi.fn(),
    setHomeChannel: vi.fn<(json: string) => void>(),
  };
  render(
    <FlagsProvider value={flags}>
      <LauncherProvider value={launcher}>
        <RecommendProvider>
          <Capture />
        </RecommendProvider>
      </LauncherProvider>
    </FlagsProvider>,
  );
  await act(async () => {
    await new Promise<void>((settle) => setTimeout(settle, 0));
  });
  return { ...asked, launcher };
}

async function bootReading([top]: CardSection[]) {
  let answer: (home: CardSection[] | Promise<never>) => void = noop;
  const whole = new Promise<CardSection[]>((resolve) => {
    answer = resolve;
  });
  const booted = await boot(async (asked) => {
    if (top) {
      asked?.first?.(top);
    }
    return whole;
  });
  const read = (home: CardSection[] | Promise<never>) => act(async () => answer(home));
  return { ...booted, read };
}

describe('RecommendProvider', () => {
  it('asks for the home as cards, naming every layout the television draws', async () => {
    const home = [section('hero', 'hero'), section('trending', 'ranked')];

    const { homeCards } = await boot(home);

    expect(homeCards).toHaveBeenCalledWith({
      layouts: ['hero', 'spotlight', 'collection', 'ranked', 'wide'],
      first: expect.any(Function),
    });
    expect(seen.sections).toEqual(home);
  });

  it('names the layouts that have a shape too, for an account that has them', async () => {
    const { homeCards } = await boot([section('hero', 'hero')], undefined, { newLayouts: true });

    expect(homeCards).toHaveBeenCalledExactlyOnceWith({
      layouts: expect.arrayContaining(['ranked', ...SHAPED_LAYOUTS]),
      first: expect.any(Function),
    });
  });

  it('shows the hero while the rows under it are still being read', async () => {
    const home = [FILMS, section('for-you', 'rail')];

    const { launcher, read } = await bootReading(home);
    const early = { ...seen, pushes: launcher.setHomeChannel.mock.calls.length };
    await read(home);

    expect(early).toMatchObject({ sections: [FILMS], isAnswered: true, pushes: 0 });
    expect(seen.sections).toEqual(home);
    expect(launcher.setHomeChannel).toHaveBeenCalledTimes(1);
  });

  it('waits for the whole home when it opens on no hero', async () => {
    const home = [section('recent', 'rail'), section('for-you', 'rail')];

    const { read } = await bootReading(home);
    const early = seen;
    await read(home);

    expect(early.sections).toEqual([]);
    expect(early.isAnswered).toBe(false);
    expect(seen.sections).toEqual(home);
  });

  it('keeps the hero when the rest of the home cannot be read', async () => {
    const home = [FILMS];

    const { launcher, read } = await bootReading(home);
    await read(Promise.reject(new Error('unreadable')));

    expect(seen.sections).toEqual(home);
    expect(launcher.setHomeChannel).toHaveBeenCalledTimes(1);
  });

  it('keeps every row on screen while a newer home is being read', async () => {
    const before = [section('hero', 'hero'), section('for-you', 'rail')];
    const { homeCards } = await boot(before);
    homeCards.mockImplementationOnce(async (asked) => {
      asked?.first?.(section('later', 'hero'));
      return new Promise<CardSection[]>(noop);
    });

    await act(async () => seen.refresh());

    expect(homeCards).toHaveBeenCalledTimes(2);
    expect(seen.sections).toEqual(before);
  });

  it('spends no request on a featured title when the home opens on a hero', async () => {
    const { featured } = await boot([section('hero', 'hero')]);

    expect(featured).not.toHaveBeenCalled();
    expect(seen.featured).toBeNull();
  });

  it('asks a server whose home carries no hero for its featured title', async () => {
    const { featured } = await boot([section('recent', 'rail')], async () => SILO);

    expect(featured).toHaveBeenCalledTimes(1);
    expect(seen.featured).toEqual(SILO);
  });

  it('says when the server answered for all of it', async () => {
    let answer: (title: SectionItem | null) => void = noop;
    const featured = new Promise<SectionItem | null>((resolve) => {
      answer = resolve;
    });
    await boot([section('recent', 'rail')], () => featured);
    const before = seen.isAnswered;

    await act(async () => answer(null));

    expect(before).toBe(false);
    expect(seen.isAnswered).toBe(true);
  });

  it('keeps the home it was given when the featured title cannot be fetched', async () => {
    const home = [section('recent', 'rail')];

    const { featured } = await boot(home, async () => {
      throw new Error('offline');
    });

    expect(featured).toHaveBeenCalledTimes(1);
    expect(seen.sections).toEqual(home);
    expect(seen.featured).toBeNull();
    expect(seen.isAnswered).toBe(true);
  });

  it('asks the server again when the rows are refreshed', async () => {
    const before = [section('recent', 'rail')];
    const after = [section('hero', 'hero'), section('for-you', 'rail')];
    const { homeCards } = await boot(before);
    homeCards.mockResolvedValueOnce(after);

    await act(async () => {
      seen.refresh();
      await new Promise<void>((settle) => setTimeout(settle, 0));
    });

    expect(homeCards).toHaveBeenCalledTimes(2);
    expect(seen.sections).toEqual(after);
  });

  it('keeps the newest answer when an older request lands after it', async () => {
    const stale = [section('stale', 'hero')];
    const fresh = [section('fresh', 'hero')];
    const { homeCards } = await boot([section('first', 'hero')]);
    const pending: ((home: CardSection[]) => void)[] = [];
    homeCards
      .mockImplementationOnce(
        () =>
          new Promise((settle) => {
            pending.push(settle);
          }),
      )
      .mockResolvedValueOnce(fresh);

    await act(async () => {
      seen.refresh();
      seen.refresh();
      await new Promise<void>((settle) => setTimeout(settle, 0));
      pending.at(0)?.(stale);
      await new Promise<void>((settle) => setTimeout(settle, 0));
    });

    expect(seen.sections).toEqual(fresh);
  });

  it('mirrors the generic rows to the launcher from card sections', async () => {
    const dune = mediaCard({ id: 'm1', title: 'Dune', year: 2021, addedAt: '2026-01-01' });
    const recent: CardSection = {
      ...section('recent', 'rail'),
      title: 'New movies',
      items: [{ type: 'movie', item: dune }],
    };

    const { launcher } = await boot([section('hero', 'hero'), recent]);

    const published = JSON.parse(String(launcher.setHomeChannel.mock.calls[0]?.[0]));
    expect(published).toEqual([
      { title: 'New movies', items: [expect.objectContaining({ id: 'm1', subtitle: '2021' })] },
    ]);
  });
});
