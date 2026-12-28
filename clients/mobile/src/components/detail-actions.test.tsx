import type { MediaItem } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { DownloadState } from '#mobile/lib/downloads';

interface Held {
  rating: { reaction: string | null; choose: Mock };
  trailer: { label: string; open: Mock } | null;
  modules: Mock;
  download: DownloadState;
}

const held = vi.hoisted((): Held => ({
  rating: { reaction: null, choose: vi.fn() },
  trailer: null,
  modules: vi.fn(() => []),
  download: { status: 'none' },
}));
const list = vi.hoisted(() => ({ inList: false, toggle: vi.fn() }));
const router = vi.hoisted(() => ({ dismissTo: vi.fn() }));
const sharePage = vi.hoisted(() => vi.fn<(path: string) => void>());

vi.mock('#mobile/components/ui', async () => {
  const { useImperativeHandle, useState } = await import('react');
  function SheetModal({
    ref,
    children,
  }: Readonly<{
    ref: Ref<{ present(): void; dismiss(then?: () => void): void }>;
    children: ReactNode;
  }>) {
    const [open, setOpen] = useState(false);
    useImperativeHandle(ref, () => ({
      present: () => setOpen(true),
      dismiss: (then) => {
        setOpen(false);
        then?.();
      },
    }));
    return open ? children : null;
  }
  return {
    SheetModal,
    SheetBody: ({ children }: Readonly<{ children: ReactNode }>) => children,
    SheetTitle: ({ children }: Readonly<{ children: ReactNode }>) => children,
  };
});
vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/reaction.hook', () => ({ useReaction: () => held.rating }));
vi.mock('#mobile/lib/my-list.hook', () => ({ useMyList: () => list }));
vi.mock('#mobile/lib/use-trailer-link.hook', () => ({ useTrailerLink: () => held.trailer }));
vi.mock('#mobile/lib/module-entries.hook', () => ({ useModuleEntries: held.modules }));
vi.mock('#mobile/lib/share-page.hook', () => ({ useSharePage: () => sharePage }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    stateFor: () => held.download,
    canDownload: (item: MediaItem) => item.container !== '',
  }),
}));
vi.mock('#mobile/components/cast/cast-sheet.component', () => ({ CastSheet: () => null }));
vi.mock('@kromatv/ui', () => ({ useCast: () => ({ playOn: vi.fn() }) }));

const { DetailActions } = await import('./detail-actions.component');

function title(kind: 'movie' | 'episode', showId: string | null = null): MediaItem {
  return mediaItem('itm_1', { title: 'Dune', kind, showId });
}

function actions(
  item: MediaItem,
  watched: Readonly<{ on: boolean; toggle(): void }>,
  onReport: () => void = vi.fn(),
) {
  render(
    <DetailActions
      playLabel="Play"
      onPlay={vi.fn()}
      watched={watched.on}
      onToggleWatched={watched.toggle}
      onReport={onReport}
      item={item}
    />,
  );
}

function button(name: string | RegExp): HTMLElement {
  return screen.getByRole('button', { name });
}

function drawn(control: HTMLElement): string | undefined {
  const icon = control.querySelector('svg')?.getAttribute('class') ?? '';
  return /tabler-icon-([\w-]+)/.exec(icon)?.[1];
}

function rate(name: string) {
  fireEvent.click(button(/^content\.rate/));
  fireEvent.click(button(name));
}

beforeEach(() => {
  held.rating = { reaction: null, choose: vi.fn() };
  held.trailer = null;
  held.modules.mockReset().mockReturnValue([]);
  held.download = { status: 'none' };
  list.inList = false;
});

describe('the rounds under a title', () => {
  it('rate a film with the reaction chosen', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    rate('content.love');

    expect(held.rating.choose).toHaveBeenCalledWith('love');
  });

  it('take the reaction back when the one held is chosen again', () => {
    held.rating.reaction = 'love';
    actions(title('movie'), { on: false, toggle: vi.fn() });

    rate('content.love');

    expect(held.rating.choose).toHaveBeenCalledWith(null);
  });

  it('wear the reaction held on the Rate round', () => {
    held.rating.reaction = 'not-for-me';

    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(drawn(button('content.rate: content.notInterested'))).toBe('thumb-down-filled');
  });

  it('offer nothing to rate on an episode', () => {
    actions(title('episode'), { on: false, toggle: vi.fn() });

    expect(screen.queryByRole('button', { name: /^content\.rate/ })).toBeNull();
  });

  it('put a film on My List when pressed, and fill the bookmark once it is', () => {
    list.inList = true;
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('nav.myList'));

    expect(list.toggle).toHaveBeenCalledOnce();
    expect(drawn(button('nav.myList'))).toBe('bookmark-filled');
  });

  it('open the trailer from its round when the title has one', () => {
    held.trailer = { label: 'trailer.watch', open: vi.fn() };
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('trailer.watch'));

    expect(held.trailer.open).toHaveBeenCalledOnce();
  });

  it('name each round under its icon, in order', () => {
    held.trailer = { label: 'trailer.watch', open: vi.fn() };

    actions(title('movie'), { on: false, toggle: vi.fn() });

    const names = screen.getAllByText(/^(nav\.myList|content\.rate|trailer\.watch|content\.more)$/);
    expect(names.map((name) => name.textContent)).toEqual([
      'nav.myList',
      'content.rate',
      'trailer.watch',
      'content.more',
    ]);
  });
});

function fills(): string[] {
  return [...document.querySelectorAll<HTMLElement>('[style]')]
    .map(({ style }) => style.width)
    .filter((width) => width.endsWith('%'));
}

describe('the download button', () => {
  it.each([
    { status: 'preparing', progress: 0.4 } as const,
    { status: 'downloading', progress: 0.4 } as const,
  ])('fills as far as the download is ($status)', (state) => {
    held.download = state;

    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(fills()).toEqual(['40%']);
  });

  it.each([
    { status: 'none' } as const,
    { status: 'preparing', progress: -1 } as const,
    { status: 'downloading', progress: 0 } as const,
  ])('is empty before anything is known to have moved ($status)', (state) => {
    held.download = state;

    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(fills()).toEqual([]);
  });

  it('is offered for a title with a file', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(screen.getByText('offline.download')).toBeTruthy();
  });

  it('is left out for a title known only by its card', () => {
    actions({ ...title('movie'), container: '' }, { on: false, toggle: vi.fn() });

    expect(screen.queryByText('offline.download')).toBeNull();
  });
});

describe('the rounds under an episode', () => {
  it('lead back to its series between My List and More', () => {
    actions(title('episode', 'show_1'), { on: false, toggle: vi.fn() });

    const names = screen.getAllByText(/^(nav\.myList|content\.openShow|content\.more)$/);
    expect(names.map((name) => name.textContent)).toEqual([
      'nav.myList',
      'content.openShow',
      'content.more',
    ]);
  });

  it('open the series of the episode', () => {
    actions(title('episode', 'show_1'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('content.openShow'));

    expect(router.dismissTo).toHaveBeenCalledWith('/show/show_1');
  });

  it('offer no series to a film', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(screen.queryByRole('button', { name: 'content.openShow' })).toBeNull();
  });
});

describe('the More sheet under a title', () => {
  it('holds Mark watched, Play on TV and Report', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('content.more'));

    expect(screen.getByText('content.markWatched')).toBeTruthy();
    expect(screen.getByText('cast.title')).toBeTruthy();
    expect(screen.getByText('report.action')).toBeTruthy();
  });

  it('skips the entries the page does not offer', () => {
    render(<DetailActions playLabel="Play" onPlay={vi.fn()} item={title('movie')} />);

    fireEvent.click(button('content.more'));

    expect(screen.getByText('cast.title')).toBeTruthy();
    expect(screen.queryByText('content.markWatched')).toBeNull();
    expect(screen.queryByText('report.action')).toBeNull();
  });

  it('marks a film watched, then closes', () => {
    const toggle = vi.fn();
    actions(title('movie'), { on: false, toggle });
    fireEvent.click(button('content.more'));

    fireEvent.click(screen.getByText('content.markWatched'));

    expect(toggle).toHaveBeenCalledOnce();
    expect(screen.queryByText('cast.title')).toBeNull();
  });

  it('adds what the modules offer on an episode after Report', () => {
    held.modules.mockReturnValue([
      { key: 'module:tv.kroma.notes:scene', icon: 'pin', label: 'Scene', onSelect: vi.fn() },
    ]);
    actions(title('episode'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('content.more'));

    expect(held.modules).toHaveBeenCalledWith('episode', 'itm_1');
    const rows = screen.getAllByRole('button').map((row) => row.textContent);
    expect(rows.slice(-2)).toEqual(['report.action', 'Scene']);
  });

  it('shares the page of a film on the server', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });
    fireEvent.click(button('content.more'));

    fireEvent.click(screen.getByText('common.share'));

    expect(sharePage).toHaveBeenCalledExactlyOnceWith('/movies/itm_1');
  });

  it('offers to mark a watched film unwatched', () => {
    actions(title('movie'), { on: true, toggle: vi.fn() });

    fireEvent.click(button('content.more'));

    expect(screen.getByText('content.markUnwatched')).toBeTruthy();
  });

  it('sends the viewer to report the film', () => {
    const report = vi.fn();
    actions(title('movie'), { on: false, toggle: vi.fn() }, report);
    fireEvent.click(button('content.more'));

    fireEvent.click(screen.getByText('report.action'));

    expect(report).toHaveBeenCalledOnce();
  });
});
