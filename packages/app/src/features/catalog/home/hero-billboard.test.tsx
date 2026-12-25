// @vitest-environment jsdom

import { metadata } from '@kromatv/client/test';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawInShell } from './home-shell.fixture';
import { BillboardSkeleton, HeroBillboard } from './hero-billboard.component';
import { movieEntry, showEntry } from './row-entry.fixture';

const crime = metadata({ genres: ['Crime', 'Thriller', 'Drama'] });

const heat = movieEntry('itm_1', 'Heat', { year: 1995, durationMs: 10_620_000, metadata: crime });

const artOf = (container: HTMLElement) =>
  container.querySelector('img')?.getAttribute('src') ?? null;

beforeEach(() => {
  windowWidth(390);
});
afterEach(cleanup);

describe('the home billboard', () => {
  it('heads its copy with the title', () => {
    drawInShell(<HeroBillboard entry={heat} />);

    expect(screen.getByRole('heading', { name: 'Heat' })).toBeTruthy();
  });

  it('sets its note on a pill of its own, above the title', () => {
    drawInShell(<HeroBillboard entry={heat} note="Trending" />);

    const note = screen.getByText('Trending');
    const title = screen.getByText('Heat');

    expect(note.contains(title)).toBe(false);
    expect(note.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('draws no note when the server gave none', () => {
    drawInShell(<HeroBillboard entry={heat} />);

    expect(screen.queryByText('Trending')).toBeNull();
  });

  it('writes the year, the runtime and two genres under the title', () => {
    drawInShell(<HeroBillboard entry={heat} />);

    expect(screen.getByText('1995 · 2h57 · Crime · Thriller')).toBeTruthy();
  });

  it('draws the poster of a title with no backdrop', () => {
    const { container } = drawInShell(<HeroBillboard entry={heat} />);

    expect(artOf(container)).toContain('/poster');
  });

  it('draws no art before there is a server to load it from', () => {
    const { container } = drawInShell(<HeroBillboard entry={heat} />, { client: null });

    expect(artOf(container)).toBeNull();
  });

  it("opens the title's page from its art", () => {
    drawInShell(<HeroBillboard entry={heat} />);

    expect(screen.getByRole('link', { name: 'More info' }).getAttribute('href')).toBe(
      '/movie/itm_1',
    );
  });

  it('plays a film from its Play button', () => {
    drawInShell(<HeroBillboard entry={heat} />);

    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/watch/itm_1');
  });

  it('offers to resume a title the viewer started', () => {
    drawInShell(<HeroBillboard entry={heat} progress={0.4} />);

    expect(screen.getByRole('link', { name: 'Resume' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Heat' })).toBeTruthy();
  });

  it("opens a show's page from its Play button", () => {
    drawInShell(<HeroBillboard entry={showEntry('shw_1', 'Andor')} />);

    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/show/shw_1');
  });

  it('adds the title to the list from beside Play', () => {
    const toggle = vi.fn();

    drawInShell(<HeroBillboard entry={heat} />, {
      MyList: ({ children }) => children({ inList: false, toggle }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'My list' }));

    expect(toggle).toHaveBeenCalledOnce();
  });

  it('says the title is on the list once it is', () => {
    drawInShell(<HeroBillboard entry={heat} />, {
      MyList: ({ children }) => children({ inList: true, toggle: () => undefined }),
    });

    expect(screen.getByRole('button', { name: 'In my list', pressed: true })).toBeTruthy();
  });
});

describe('the hero held while the home is on its way', () => {
  it('draws nothing a reader can reach', () => {
    const { container } = drawInShell(<BillboardSkeleton />);

    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
