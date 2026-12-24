// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', async () => ({ Stack: (await import('./stack.fixture')).stackStub }));

const { PageHeader } = await import('./page-header.component');

afterEach(cleanup);

describe('what a page says to the bar over it', () => {
  it('names the page, with its action beside the name', () => {
    render(<PageHeader title="Genres" right={<button type="button">Sort</button>} />);

    expect(screen.getByRole('banner').textContent).toBe('GenresSort');
  });

  it('leaves the bar empty for a page that has no name yet', () => {
    render(<PageHeader />);

    expect(screen.getByRole('banner').textContent).toBe('');
  });
});
