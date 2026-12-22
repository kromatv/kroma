// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { filmCard } from '#mobile/lib/offline/catalogue.fixture';

const app = vi.hoisted(() => ({
  push: vi.fn(),
  backdropFor: vi.fn((card: { id: string }, _width: number) => `/scene/${card.id}`),
}));

vi.mock('expo-router', () => ({ useRouter: () => ({ push: app.push }) }));
vi.mock('#mobile/lib/layout', () => ({
  usePageWidth: () => 400,
  useGutters: () => ({ left: 20, right: 20 }),
}));
vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/title-screen.fixture')).i18nStub,
);
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { backdropFor: app.backdropFor } } }),
}));

const { GenreTiles } = await import('./genre-tiles.component');

const GENRES = [
  { name: 'Drama', slug: 'drama', count: 12 },
  { name: 'Science Fiction', slug: 'science-fiction', count: 3 },
];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('GenreTiles', () => {
  it('counts the titles of each genre and opens its page', () => {
    render(<GenreTiles genres={GENRES} showcases={new Map()} />);

    fireEvent.click(screen.getByText('person.titleCount 3'));

    expect(screen.getByText('person.titleCount 12')).toBeTruthy();
    expect(app.push).toHaveBeenCalledExactlyOnceWith('/genre/878');
    expect(app.backdropFor).not.toHaveBeenCalled();
  });

  it("asks for a genre's scene at the width of its cell", () => {
    const heat = filmCard('heat', 'Heat');

    render(<GenreTiles genres={GENRES} showcases={new Map([['drama', heat]])} />);

    const [card, width] = app.backdropFor.mock.lastCall ?? [];
    expect(card).toBe(heat);
    expect(width).toBeGreaterThan(100);
    expect(width).toBeLessThan(180);
  });
});
