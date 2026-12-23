// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';
import { House } from './house.component';
import { Household } from './household.component';
import { Original } from './original.component';

const headings = (level: number) =>
  screen.getAllByRole('heading', { level }).map(({ textContent }) => textContent);

beforeEach(() => {
  watchByHand();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('House', () => {
  it('says the three things to do, in order', () => {
    render(<House />);

    expect(headings(3)).toEqual([
      m.home_step_install_title(),
      m.home_step_folders_title(),
      m.home_step_open_title(),
    ]);
  });
});

describe('Household', () => {
  it('has a scene for each thing people do with it', () => {
    render(<Household />);

    expect(headings(3)).toEqual([
      m.home_tour_profiles_title(),
      m.home_continue_title(),
      m.home_tour_together_title(),
      m.home_offline_title(),
      m.home_tour_dashboard_title(),
    ]);
  });
});

describe('Original', () => {
  it('lets the reader compare the copy with the file', () => {
    render(<Original />);

    expect(screen.getByRole('slider', { name: m.home_original_slide() })).toBeDefined();
    expect(screen.getByAltText(m.home_original_alt())).toBeDefined();
  });
});
