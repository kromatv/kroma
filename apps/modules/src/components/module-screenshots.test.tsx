import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ModuleScreenshots } from './module-screenshots.component';

const SITE = 'https://modules.kroma.tv/';

describe('ModuleScreenshots', () => {
  it('names each picture by its place among them', () => {
    render(<ModuleScreenshots addresses={[`${SITE}a.webp`, `${SITE}b.webp`]} />);

    const names = screen.getAllByRole('button').map((tile) => tile.getAttribute('aria-label'));

    expect(names).toEqual(['Screenshot 1 of 2', 'Screenshot 2 of 2']);
  });

  it('draws nothing for a module that shows no picture', () => {
    const { container } = render(<ModuleScreenshots addresses={[]} />);

    expect(container.childElementCount).toBe(0);
  });
});
