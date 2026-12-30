import { CardSection } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomeSection } from '#web/features/catalog/home/entries';

const artwork = {
  resolve: (url?: string | null) => url ?? null,
  logoFor: ({ metadata }: Readonly<{ metadata?: Readonly<{ logoUrl?: string }> }>) =>
    metadata?.logoUrl ?? null,
  backdropFor: () => null,
  posterFor: () => 'p.webp',
  showPosterFor: () => 'p.webp',
};

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: { media: { artwork } } }),
}));
vi.mock('#web/shared/ui', () => ({
  Image: ({ src }: { src: string | null }) => (src ? <img src={src} alt="" /> : null),
}));
vi.mock('#web/shared/lib/providers/mylist', () => ({
  useMyList: () => ({ inList: () => false, toggle: () => undefined }),
}));
vi.mock('#web/shared/ui/navigation/route-link.component', () => ({
  RouteLink: ({ children }: { children?: ReactNode }) => <a href="/watch">{children}</a>,
}));
vi.mock('#web/features/catalog/home/entry-link', () => ({
  entryLink: () => <a href="/title">info</a>,
}));
const page = vi.hoisted(() => ({ width: 1440 }));

vi.mock('@kromatv/app', () => ({
  sectionRows: (drawn: HomeSection) => drawn.items,
  usePageWidth: () => page.width,
  WideRail: ({ entries }: { entries: readonly unknown[] }) => <p>{`${entries.length} titles`}</p>,
}));

const { Spotlight } = await import('#web/features/catalog/home/spotlight.component');
const { SpotlightInset } = await import('#web/features/catalog/home/spotlight-band.component');

const movie = (id: string, title: string) => ({
  type: 'movie',
  item: {
    id,
    title,
    kind: 'movie',
    year: 2010,
    durationMs: 79 * 60_000,
    video: null,
    library: 'l1',
    addedAt: '2026-01-01T00:00:00Z',
    metadata: {
      provider: 'tmdb',
      tmdbId: 45649,
      title,
      overview: 'A tyre with a mind of its own.',
      genres: [],
      rating: 5.9,
      tmdbUrl: 'https://www.themoviedb.org/movie/45649',
    },
  },
});

const show = {
  type: 'show',
  show: {
    id: 's1',
    title: 'Dark',
    year: 2017,
    library: 'l1',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    seasonCount: 3,
    episodeCount: 26,
  },
};

function section(items: unknown[], extra: Record<string, unknown> = {}): HomeSection {
  return CardSection.parse({
    id: 'spot',
    title: "Don't miss",
    layout: 'spotlight',
    items,
    ...extra,
  });
}

function mount(spotlit: HomeSection) {
  return render(
    <I18nProvider locale="en">
      <Spotlight section={spotlit} />
    </I18nProvider>,
  );
}

function mountInset(spotlit: HomeSection) {
  return render(
    <I18nProvider locale="en">
      <SpotlightInset>
        <Spotlight section={spotlit} />
      </SpotlightInset>
    </I18nProvider>,
  );
}

afterEach(() => {
  page.width = 1440;
});

function stillFirst(container: HTMLElement): boolean {
  const still = [...container.querySelectorAll('img')].at(-1);
  const heading = screen.getByRole('heading', { name: 'Rubber' });
  return (
    still !== undefined &&
    (still.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  );
}

describe('the spotlight', () => {
  it('draws one title with why it was picked and the ways into it', () => {
    mount(section([movie('m1', 'Rubber')], { notes: { m1: 'For you' } }));

    expect(screen.getByRole('heading', { name: 'Rubber' })).toBeTruthy();
    expect(screen.getByText('For you')).toBeTruthy();
    expect(screen.getByText('A tyre with a mind of its own.')).toBeTruthy();
    expect(screen.getByRole('region', { name: "Don't miss" })).toBeTruthy();
    expect(screen.getByText('Play')).toBeTruthy();
    expect(screen.getByLabelText('Add to my list')).toBeTruthy();
  });

  it('falls back to the section reason when the title has no note', () => {
    mount(section([movie('m1', 'Rubber')], { reason: 'Because you watched Dune' }));

    expect(screen.getByText('Because you watched Dune')).toBeTruthy();
  });

  it('offers no Play on a show, which opens on its page', () => {
    mount(section([show]));

    expect(screen.getByRole('heading', { name: 'Dark' })).toBeTruthy();
    expect(screen.queryByText('Play')).toBeNull();
  });

  it('draws a collection under its own name, with what it holds', () => {
    const titles = [movie('m1', 'Dune'), movie('m2', 'Arrival'), movie('m3', 'Sicario')];

    mount(
      section(titles, {
        layout: 'collection',
        title: 'Denis Villeneuve',
        reason: 'Deserts and silences',
      }),
    );

    expect(screen.getByRole('heading', { name: 'Denis Villeneuve' })).toBeTruthy();
    expect(screen.getByText('Featured collection')).toBeTruthy();
    expect(screen.getByText('Deserts and silences')).toBeTruthy();
    expect(screen.getByText('3 titles')).toBeTruthy();
  });

  it('keeps a spotlight to its first title, however many came', () => {
    const titles = [movie('m1', 'Dune'), movie('m2', 'Arrival'), movie('m3', 'Sicario')];

    mount(section(titles));

    expect(screen.getByRole('heading', { name: 'Dune' })).toBeTruthy();
    expect(screen.queryByText('Featured collection')).toBeNull();
  });

  it('lays the title logo over its still, when the provider has one', () => {
    const rubber = movie('m1', 'Rubber');
    const logoed = {
      ...rubber,
      item: { ...rubber.item, metadata: { ...rubber.item.metadata, logoUrl: 'logo.webp' } },
    };

    const { container } = mount(section([logoed]));

    expect(container.querySelector('img[src="logo.webp"]')).toBeTruthy();
  });

  it('draws no logo for a title the provider has none for', () => {
    const { container } = mount(section([movie('m1', 'Rubber')]));

    expect(container.querySelectorAll('img')).toHaveLength(2);
  });

  it('draws nothing when the server left it empty', () => {
    const { container } = mount(section([]));

    expect(container.textContent).toBe('');
  });
});

describe('a spotlight inside the content box', () => {
  it('says why its title was picked in place of the section name', () => {
    mountInset(section([movie('m1', 'Rubber')], { notes: { m1: 'For you' } }));

    expect(screen.getByText('For you')).toBeTruthy();
    expect(screen.queryByText("Don't miss")).toBeNull();
  });

  it('keeps the section name over a title with nothing to say', () => {
    mountInset(section([movie('m1', 'Rubber')]));

    expect(screen.getByText("Don't miss")).toBeTruthy();
  });

  it('says how many titles a collection holds', () => {
    const titles = [movie('m1', 'Dune'), movie('m2', 'Arrival'), movie('m3', 'Sicario')];

    mountInset(section(titles, { layout: 'collection', title: 'Denis Villeneuve' }));

    expect(screen.getByText('Collection · 3 titles')).toBeTruthy();
    expect(screen.queryByText('Featured collection')).toBeNull();
  });
});

describe('where a spotlight sets its words', () => {
  it('sets them beside the still on a page with the room', () => {
    page.width = 1200;

    const { container } = mountInset(section([movie('m1', 'Rubber')]));

    expect(stillFirst(container)).toBe(false);
  });

  it('sets them under the still on a page the sidebar leaves narrow', () => {
    page.width = 760;

    const { container } = mountInset(section([movie('m1', 'Rubber')]));

    expect(stillFirst(container)).toBe(true);
  });
});
