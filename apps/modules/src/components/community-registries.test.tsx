import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CommunityRegistry } from '#site/lib/community';
import { CommunityRegistries } from './community-registries.component.tsx';

const ADDRESS = 'https://modules.kroma.tv/community';

const notes: CommunityRegistry = {
  id: 'someone',
  name: 'Someone modules',
  author: 'Someone',
  repo: 'someone/kroma-modules',
  url: 'https://kroma.someone.dev',
  prefix: 'dev.someone',
  modules: [
    { id: 'dev.someone.notes', name: 'Notes', version: '1.0.0', summary: 'A pad.', icon: null },
  ],
};

describe('CommunityRegistries', () => {
  it('gives the address and asks for the first registry while there is none', () => {
    render(<CommunityRegistries registry={ADDRESS} registries={[]} />);

    expect(screen.getByText('modules.kroma.tv/community')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Be the first to list yours' })).toBeDefined();
  });

  it('names each registry, its author and what it serves', () => {
    render(<CommunityRegistries registry={ADDRESS} registries={[notes]} />);

    expect(screen.getByText('Someone modules')).toBeDefined();
    expect(screen.getByText('Notes')).toBeDefined();
    expect(screen.getByRole('link', { name: 'List yours' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Source' }).getAttribute('href')).toBe(
      'https://github.com/someone/kroma-modules',
    );
  });
});
