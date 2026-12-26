import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { listed } from '#site/lib/listed-module.fixture';
import { ModuleStory } from './module-story.component.tsx';

const NEWS = {
  '2026-12-20': 'The oldest.',
  '2026-12-26': 'The newest.',
  '2026-12-23': 'The one between.',
};

describe('ModuleStory', () => {
  it('tells what a module does and its last two changes, the rest on request', () => {
    render(<ModuleStory module={listed('vpn', { description: 'Hides torrents.', news: NEWS })} />);
    const shown = screen.getAllByText(/^The /).map((note) => note.textContent);

    fireEvent.click(screen.getByRole('button', { name: 'See all' }));

    expect(screen.getByText('Hides torrents.')).toBeDefined();
    expect(shown).toEqual(['The newest.', 'The one between.']);
    expect(screen.getByText('December 20, 2026')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws no empty heading for a module that says nothing', () => {
    render(<ModuleStory module={listed('vpn')} />);

    expect(screen.queryByRole('heading')).toBeNull();
  });
});
