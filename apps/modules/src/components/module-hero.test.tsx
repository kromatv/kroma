// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ModuleEntry } from '#site/catalog';
import { ModuleHero } from './module-hero.component';

const entry = (over: Record<string, unknown> = {}) =>
  ModuleEntry.parse({
    id: 'tv.kroma.torrents',
    name: 'Torrent downloads',
    version: '0.3.0',
    ...over,
  });

afterEach(cleanup);

describe('the head of a module page', () => {
  it('says what the module is, what it needs and where to get it', () => {
    const module = entry({
      description: 'Downloads from trackers.',
      library: true,
      engines: { server: '^0.1.0' },
      dependencies: { 'tv.kroma.vpn': '^0.2.0' },
      url: 'https://modules.kroma.tv/tv.kroma.torrents-0.3.0.kmod',
      sha256: '5770e4a5'.padEnd(64, '0'),
    });

    render(<ModuleHero module={module} />);

    for (const text of ['Torrent downloads', 'Library', 'Downloads from trackers.']) {
      expect(screen.getByText(text)).toBeDefined();
    }
    expect(screen.getByText('KROMA ^0.1.0')).toBeDefined();
    expect(screen.getByText('tv.kroma.vpn ^0.2.0')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Download' }).getAttribute('href')).toBe(module.url);
  });

  it('offers no download and names no need for an entry that has neither', () => {
    render(<ModuleHero module={entry()} />);

    expect(screen.queryByRole('link', { name: 'Download' })).toBeNull();
    expect(screen.queryByText(/^KROMA/)).toBeNull();
  });
});
