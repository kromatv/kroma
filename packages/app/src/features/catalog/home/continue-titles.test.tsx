import type { FlagValues } from '@kromatv/client/flags';
import type { ContinueItem } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ContinueTitles } from './continue-titles.component';
import { drawInShell } from './home-shell.fixture';
import { startedFilm } from './row-entry.fixture';

const HEAT = startedFilm('itm_heat', 3_600_000, 7_200_000);

const draw = (entries: readonly ContinueItem[], flags: FlagValues = {}) =>
  drawInShell(
    <FlagsProvider value={flags}>
      <ContinueTitles entries={entries} renderHeading={(title) => <h2>{title}</h2>} />
    </FlagsProvider>,
  );

describe('what the viewer left part way', () => {
  it('is a rail under its usual name', () => {
    draw([HEAT]);

    expect(screen.getByRole('heading', { name: 'Continue watching' })).toBeTruthy();
    expect(screen.queryByText(/ends at/)).toBeNull();
  });

  it('starts with the last title, large, in the new layouts', () => {
    draw([HEAT], { newLayouts: true });

    expect(screen.getByRole('heading', { name: 'Pick up where you stopped' })).toBeTruthy();
    expect(screen.getByText(/ends at/)).toBeTruthy();
  });

  it('is nothing, heading included, when nothing was started', () => {
    draw([], { newLayouts: true });

    expect(screen.queryByRole('heading')).toBeNull();
  });
});
