import { ItemId } from '@kromatv/client/media';
import { ModuleId } from '@kromatv/client/modules';
import { fakeClient } from '@kromatv/client/test';
import type { Trailer, TrailerList } from '@kromatv/client/trailers';
import type { ActionOutcome, ContributedAction } from '@kromatv/client/ui';
import { Focusable } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen, press, steer, wearsRing } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { TvClientProvider, TvNavProvider } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { TitleActionRow } from '#tv/features/catalog/detail/title-action-row.component';
import type { MoreEntry } from '#tv/features/catalog/detail/title-more.component';

const state = vi.hoisted(
  (): {
    reaction: string | null;
    listed: boolean;
    react: Mock;
    toggleList: Mock;
    toggleSeen: Mock;
    toast: Mock;
  } => ({
    reaction: null,
    listed: false,
    react: vi.fn(),
    toggleList: vi.fn(),
    toggleSeen: vi.fn(),
    toast: vi.fn(),
  }),
);

vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast: state.toast,
}));

vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => state.listed, toggle: state.toggleList }),
}));
vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, toggle: state.toggleSeen }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => state.reaction, set: state.react }),
}));

const inputHost = createInputTestHost();
const DUNE = ItemId.parse('m1');
const THEME: MoreEntry = {
  key: 'theme',
  icon: 'volume-off',
  label: 'Mute theme music',
  onSelect: () => undefined,
};
const NO_TRAILER: TrailerList = { playable: false, trailers: [] };
const TRAILER: Trailer = {
  video: 'Way9Dexny3w',
  name: 'Official Trailer',
  language: 'en',
  version: 'localized',
  kind: 'trailer',
  official: true,
  publishedAt: null,
};

const PIN: ContributedAction = {
  module: ModuleId.parse('tv.kroma.notes'),
  id: 'pin',
  slot: 'title.actions',
  label: 'Pin',
  icon: 'pin',
};

const PINS = async () => ({ actions: [PIN] });

interface Mount {
  remote?: boolean;
  onReport?: () => void;
  trailers?: TrailerList | Promise<TrailerList>;
  actions?: () => Promise<{ actions: ContributedAction[] }>;
  run?: Mock<(...args: unknown[]) => Promise<ActionOutcome>>;
}

function mount({
  remote = false,
  onReport = vi.fn(),
  trailers = NO_TRAILER,
  actions = async () => ({ actions: [] }),
  run = vi.fn(),
}: Mount = {}) {
  const client = fakeClient({
    trailers: { list: async () => trailers },
    ui: { actions, run },
  });
  inputHost.render(
    onScreen(
      <TvClientProvider client={client}>
        <TvNavProvider screens={stubScreens({})}>
          <TitleActionRow
            id={DUNE}
            trailer={{ kind: 'movie', tmdbId: 693134, title: 'Dune' }}
            extras={[THEME, null]}
            onReport={onReport}
          >
            <Focusable label="Play" autoFocus />
          </TitleActionRow>
        </TvNavProvider>
      </TvClientProvider>,
      { remote },
    ),
  );
  return { onReport, run };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

function open(name: string | RegExp) {
  fireEvent.click(button(name));
}

function choose(reaction: string) {
  open(/^Rate/);
  fireEvent.click(button(reaction));
}

async function stepRight(): Promise<string | undefined> {
  await steer('ArrowRight');
  return ['Add to my list', 'Rate', 'More'].find((name) => wearsRing(button(name)));
}

afterEach(() => {
  state.reaction = null;
  state.listed = false;
});

describe('the title action row under a remote', () => {
  it('walks from Play to My list, Rate and More with Right', async () => {
    mount({ remote: true });

    const walked = [await stepRight(), await stepRight(), await stepRight()];

    expect(walked).toEqual(['Add to my list', 'Rate', 'More']);
  });

  it('names the round that has the focus under it, and only that one', async () => {
    mount({ remote: true });

    await steer('ArrowRight');
    await steer('ArrowRight');

    expect(screen.getByText('Rate')).toBeTruthy();
    expect(screen.queryByText('Add to my list')).toBeNull();
    expect(screen.queryByText('More')).toBeNull();
  });
});

describe('the My list round', () => {
  it('puts the title on the list', () => {
    mount();

    fireEvent.click(button('Add to my list'));

    expect(state.toggleList).toHaveBeenCalledWith(DUNE);
  });

  it('says that the title is on it', () => {
    state.listed = true;

    mount();

    expect(button('In my list').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('the Rate round', () => {
  it('holds the reaction chosen through the client', () => {
    mount();

    choose('Love');

    expect(state.react).toHaveBeenCalledWith(DUNE, 'love');
  });

  it('changes the reaction held for the one chosen', () => {
    state.reaction = 'like';
    mount();

    choose('Not for me');

    expect(state.react).toHaveBeenCalledWith(DUNE, 'not-for-me');
  });

  it('clears the reaction held when it is chosen again', () => {
    state.reaction = 'love';
    mount();

    choose('Love');

    expect(state.react).toHaveBeenCalledWith(DUNE, null);
  });

  it('wears the reaction held', () => {
    state.reaction = 'love';

    mount();

    expect(button('Rate: Love')).toBeTruthy();
  });
});

describe('the More round', () => {
  it('holds Mark watched, the page extras that apply and Report, in that order', () => {
    mount();

    fireEvent.click(button('More'));

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Mark as watched',
      'Mute theme music',
      'Report a problem',
    ]);
  });

  it('offers the trailer first once the server can play one', async () => {
    mount({ trailers: { playable: true, trailers: [TRAILER] } });
    await act(async () => undefined);

    open('More');

    expect(screen.getAllByRole('menuitem')[0]?.textContent).toBe('Trailer');
  });

  it('gives Up the trailer that comes once the menu is open', async () => {
    const late = { arrive: (_list: TrailerList): void => undefined };
    const trailers = new Promise<TrailerList>((resolve) => {
      late.arrive = resolve;
    });
    mount({ remote: true, trailers });
    open('More');
    const first = screen.getByRole('menuitem', { name: 'Mark as watched' });
    await waitFor(() => expect(wearsRing(first)).toBe(true));

    late.arrive({ playable: true, trailers: [TRAILER] });
    const trailer = await screen.findByRole('menuitem', { name: 'Trailer' });

    await waitFor(async () => {
      await steer('ArrowUp');
      expect(wearsRing(trailer)).toBe(true);
    });
  });

  it('marks the title watched', () => {
    mount();
    open('More');

    press('Mark as watched', 'menuitem');

    expect(state.toggleSeen).toHaveBeenCalledWith(DUNE);
  });

  it.each([
    ['what the modules add', PINS, 'Pin'],
    [
      'Report when that cannot be read',
      () => Promise.reject(new Error('gone')),
      'Report a problem',
    ],
  ])('ends on %s', async (_, actions, last) => {
    mount({ actions });
    await act(async () => undefined);

    open('More');

    expect(screen.getAllByRole('menuitem').at(-1)?.textContent).toBe(last);
  });

  it.each<[string, ActionOutcome, string]>([
    ['what the module said', { kind: 'notice', text: 'Pinned' }, 'Pinned'],
    ['it done when it asks for what no television shows', { kind: 'refresh' }, 'Pin: done'],
  ])('runs a module action on the title and says %s', async (_, outcome, message) => {
    const run = vi.fn(async () => outcome);
    mount({ actions: PINS, run });
    await act(async () => undefined);
    open('More');

    press('Pin', 'menuitem');
    await act(async () => undefined);

    expect(run).toHaveBeenCalledWith(PIN, { kind: 'movie', id: DUNE });
    expect(state.toast).toHaveBeenCalledWith({ message });
  });

  it('reports the title', () => {
    const { onReport } = mount();
    open('More');

    press('Report a problem', 'menuitem');

    expect(onReport).toHaveBeenCalledOnce();
  });
});
