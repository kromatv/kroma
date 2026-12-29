import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CategoryTile } from './category-tile.component';

describe('<CategoryTile>', () => {
  it('names itself by its label and what it says under it', () => {
    render(<CategoryTile label="Horreur" meta="144 titres" />);
    expect(screen.getByLabelText('Horreur, 144 titres')).toBeTruthy();
  });

  it('draws a glyph beside the label when it is given one', () => {
    const { container } = render(<CategoryTile label="Horreur" icon="ghost" />);
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('draws none where the genre has no glyph to draw', () => {
    const { container } = render(<CategoryTile label="Horreur" />);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
  });
});
