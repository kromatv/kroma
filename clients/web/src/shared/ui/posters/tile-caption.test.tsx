import { I18nProvider } from '@kromatv/ui';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TileCaption } from './tile-caption.component';

const DUNE = { title: 'Dune', kind: 'movie', year: 2021, rating: 7.84 } as const;

function caption(over: Partial<{ year: number | null; rating: number | null }> = {}) {
  const { container } = render(
    <I18nProvider locale="en">
      <TileCaption {...DUNE} {...over} />
    </I18nProvider>,
  );
  return container;
}

describe('TileCaption', () => {
  it('says the rating, the year and the kind under the title', () => {
    expect(caption().textContent).toBe('Dune7.8·2021·Movie');
  });

  it('puts no dot before the first detail of a title without a rating', () => {
    expect(caption({ rating: null }).textContent).toBe('Dune2021·Movie');
  });

  it('leaves out a year nobody knows', () => {
    expect(caption({ year: null }).textContent).toBe('Dune7.8·Movie');
  });

  it('hides the details that would need a second line', () => {
    const details = caption().firstElementChild?.lastElementChild;
    if (!details) {
      throw new Error('the caption has no line of details');
    }
    const { flexWrap, height, overflowY } = getComputedStyle(details);

    expect({ flexWrap, height, overflowY }).toEqual({
      flexWrap: 'wrap',
      height: '18px',
      overflowY: 'hidden',
    });
  });
});
