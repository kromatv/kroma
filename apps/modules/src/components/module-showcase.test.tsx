import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { listed } from '#site/lib/listed-module.fixture';
import { ModuleShowcase } from './module-showcase.component.tsx';

describe('ModuleShowcase', () => {
  it('leads to each module by its name, under what it is for', () => {
    const lights = listed('tv.kroma.lights', {
      name: 'Lights',
      tagline: 'The room dims.',
      author: 'KROMA',
    });
    render(<ModuleShowcase modules={[lights, listed('notes')]} />);

    const covers = screen.getAllByRole('link');

    expect(covers.map((cover) => cover.getAttribute('href'))).toEqual([
      '/module/tv.kroma.lights',
      '/module/notes',
    ]);
    expect(covers[0]?.textContent).toBe('More modulesThe room dims.LightsKROMA');
  });

  it('draws nothing where there is nothing to feature', () => {
    const { container } = render(<ModuleShowcase modules={[]} />);

    expect(container.textContent).toBe('');
  });
});
