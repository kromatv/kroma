// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StatsState } from '#site/components/stats/use-stats.hook';
import type { Stats } from '#site/lib/stats';
import { SponsorFigures } from './sponsor-figures.component.tsx';

const STATS: Stats = {
  instances: 34,
  clients: { tv: 11, mobile: 77, desktop: 154, total: 242 },
  versions: [],
  platforms: [],
  installs: [],
  countries: [],
  locales: [],
  modules: [],
  history: [],
  updatedAt: 1_760_000_000,
};

const ready = (stats: Stats): StatsState => ({ kind: 'ready', stats, fetchedAt: 1_760_000_000 });

const values = () => [...document.querySelectorAll('dd')].map((dd) => dd.textContent);

afterEach(cleanup);

describe('SponsorFigures', () => {
  it('names every figure but shows no number while the numbers load', () => {
    render(<SponsorFigures state={{ kind: 'loading' }} />);

    expect(screen.getAllByRole('term')).toHaveLength(4);
    expect(values()).toEqual(['', '', '', '']);
  });

  it('shows each figure the collector published, in the reader’s number format', () => {
    const stats = {
      ...STATS,
      located: { servers: 34, countries: 19 },
      sizes: { users: 79, titles: 43_077 },
    };

    render(<SponsorFigures state={ready(stats)} />);

    expect(values()).toEqual(['34', '19', '242', '43,077']);
  });

  it('shows a dash for a figure the collector did not publish rather than a zero', () => {
    render(<SponsorFigures state={ready({ ...STATS, sizes: null })} />);

    expect(values()).toEqual(['34', '-', '242', '-']);
  });
});
