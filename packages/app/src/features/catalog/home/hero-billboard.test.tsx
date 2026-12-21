// @vitest-environment jsdom

import { createQueryClient } from '@kromatv/client/query';
import { Metadata } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AppPlatform, AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { BillboardSkeleton, HeroBillboard } from './hero-billboard.component';
import { movieEntry, showEntry } from './row-entry.fixture';

const client = createQueryClient({ baseUrl: 'https://nas.test' });

function draw(ui: ReactElement, over: Partial<AppPlatform> = {}) {
  const shell = testPlatform({ client, ...over });
  return render(
    <I18nProvider locale="en">
      <Sidebar.Root>
        <AppPlatformContext value={shell}>{ui}</AppPlatformContext>
      </Sidebar.Root>
    </I18nProvider>,
  );
}

const crime = Metadata.parse({
  provider: 'tmdb',
  tmdbId: 1,
  title: null,
  overview: null,
  genres: ['Crime', 'Thriller', 'Drama'],
  tmdbUrl: 'https://tmdb.test/1',
});

const heat = movieEntry('itm_1', 'Heat', { year: 1995, durationMs: 10_620_000, metadata: crime });

const artOf = (container: HTMLElement) =>
  container.querySelector('img')?.getAttribute('src') ?? null;

beforeEach(() => {
  windowWidth(390);
});
afterEach(cleanup);

describe('the home billboard', () => {
  it('heads its copy with the title', () => {
    draw(<HeroBillboard entry={heat} />);

    expect(screen.getByRole('heading', { name: 'Heat' })).toBeTruthy();
  });

  it('sets its note on a pill of its own, above the title', () => {
    draw(<HeroBillboard entry={heat} note="Trending" />);

    const note = screen.getByText('Trending');
    const title = screen.getByText('Heat');

    expect(note.contains(title)).toBe(false);
    expect(note.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('draws no note when the server gave none', () => {
    draw(<HeroBillboard entry={heat} />);

    expect(screen.queryByText('Trending')).toBeNull();
  });

  it('writes the year, the runtime and two genres under the title', () => {
    draw(<HeroBillboard entry={heat} />);

    expect(screen.getByText('1995 · 2h57 · Crime · Thriller')).toBeTruthy();
  });

  it('draws the poster of a title with no backdrop', () => {
    const { container } = draw(<HeroBillboard entry={heat} />);

    expect(artOf(container)).toContain('/poster');
  });

  it('draws no art before there is a server to load it from', () => {
    const { container } = draw(<HeroBillboard entry={heat} />, { client: null });

    expect(artOf(container)).toBeNull();
  });

  it("opens the title's page from its art", () => {
    draw(<HeroBillboard entry={heat} />);

    expect(screen.getByRole('link', { name: 'More info' }).getAttribute('href')).toBe(
      '/movie/itm_1',
    );
  });

  it('plays a film from its Play button', () => {
    draw(<HeroBillboard entry={heat} />);

    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/watch/itm_1');
  });

  it('offers to resume a title the viewer started', () => {
    draw(<HeroBillboard entry={heat} progress={0.4} />);

    expect(screen.getByRole('link', { name: 'Resume' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Heat' })).toBeTruthy();
  });

  it("opens a show's page from its Play button", () => {
    draw(<HeroBillboard entry={showEntry('shw_1', 'Andor')} />);

    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/show/shw_1');
  });

  it('adds the title to the list from beside Play', () => {
    const toggle = vi.fn();

    draw(<HeroBillboard entry={heat} />, {
      MyList: ({ children }) => children({ inList: false, toggle }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'My list' }));

    expect(toggle).toHaveBeenCalledOnce();
  });

  it('says the title is on the list once it is', () => {
    draw(<HeroBillboard entry={heat} />, {
      MyList: ({ children }) => children({ inList: true, toggle: () => undefined }),
    });

    expect(screen.getByRole('button', { name: 'In my list', pressed: true })).toBeTruthy();
  });
});

describe('the hero held while the home is on its way', () => {
  it('draws nothing a reader can reach', () => {
    const { container } = draw(<BillboardSkeleton />);

    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
