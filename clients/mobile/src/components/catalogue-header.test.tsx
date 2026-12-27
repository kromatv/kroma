import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));

const { CatalogueHeader } = await import('./catalogue-header.component');

function header() {
  render(
    <CatalogueHeader
      title="Films"
      eyebrow="browse.library"
      countText="4 films"
      backdrop="https://img/backdrop.webp"
    >
      <button type="button">a filter</button>
    </CatalogueHeader>,
  );
}

const follows = (first: Node, second: Node) =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('the catalogue masthead', () => {
  it('counts the titles under the heading', () => {
    header();

    const heading = screen.getByRole('heading', { name: 'Films' });
    const count = screen.getByText('4 films');

    expect(follows(heading, count)).toBe(true);
    expect(heading.contains(count)).toBe(false);
  });

  it('keeps the filters in the header, under the count', () => {
    header();

    expect(follows(screen.getByText('4 films'), screen.getByText('a filter'))).toBe(true);
  });
});
