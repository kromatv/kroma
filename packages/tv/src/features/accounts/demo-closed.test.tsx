// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answering, hasFocus, openStage, press, remembered } from './account-stage.fixture';
import { TvProfiles } from './tv-profiles.component';

beforeEach(() => {
  vi.useFakeTimers();
  answering({});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the public demo with nobody signed in', () => {
  it('offers to open the demo again, and no profile or server', async () => {
    await openStage({
      screens: { profiles: TvProfiles },
      accounts: [remembered('KROMA Demo')],
      demo: { reopen: vi.fn() },
    });

    expect(screen.getByText('The demo is not answering')).toBeTruthy();
    expect(hasFocus('Try again')).toBe(true);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('opens it again on the button', async () => {
    const reopen = vi.fn();
    await openStage({ screens: { profiles: TvProfiles }, demo: { reopen } });

    await press('Try again');

    expect(reopen).toHaveBeenCalledOnce();
  });
});
