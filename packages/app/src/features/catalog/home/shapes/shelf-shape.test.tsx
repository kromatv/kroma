import { metadata } from '@kromatv/client/test';
import { Text } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { Animated } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drawInShell } from '../home-shell.fixture';
import { movieEntry, rowsOf } from '../row-entry.fixture';
import { ShelfShape } from './shelf-shape.component';

const STORY = 'A thief and a detective cross paths in Los Angeles.';

const listed = rowsOf(
  movieEntry('itm_1', 'Heat', {
    year: 1995,
    metadata: metadata({
      overview: STORY,
      rating: 7.9,
      ageRating: { label: 'R', country: 'US', borrowed: true },
    }),
  }),
  movieEntry('itm_2', 'Ronin'),
  movieEntry('itm_3', 'Collateral'),
);

const draw = (entries = listed) =>
  drawInShell(
    <ShelfShape
      title="My list"
      reason={null}
      lead={null}
      entries={entries}
      renderHeading={() => <Text>My list</Text>}
    />,
  );

const link = (name: RegExp) => screen.getByRole('link', { name });

beforeEach(() => {
  windowWidth(1440);
});

describe('the list of a viewer', () => {
  it('says more of the open title than its name', () => {
    draw();

    expect(screen.getByText('7.9★')).toBeTruthy();
    expect(screen.getByText(STORY)).toBeTruthy();
    expect(link(/^Heat, 1995/).getAttribute('href')).toBe('/movie/itm_1');
  });

  it('says why the open title is there, when it was picked', () => {
    const picked = { entry: movieEntry('itm_1', 'Heat'), rank: 1, note: 'Because you like heists' };

    draw([picked, ...rowsOf(movieEntry('itm_2', 'Ronin'))]);

    expect(screen.getByText('Because you like heists')).toBeTruthy();
    expect(link(/^Heat, .*Because you like heists$/)).toBeTruthy();
  });

  it('keeps every title a stop, the ones far from the open one as posters alone', () => {
    draw();

    expect(screen.getAllByRole('link')).toHaveLength(3);
    expect(screen.queryByText('Collateral')).toBeNull();
  });

  it('draws the title after the next one once the row has stopped', () => {
    const ends: Animated.EndCallback[] = [];
    const start = (end?: Animated.EndCallback) => void (end && ends.push(end));
    const underWay = { start, stop: () => undefined, reset: () => undefined };
    draw();
    vi.spyOn(Animated, 'timing').mockReturnValue(underWay);

    fireEvent.focusIn(link(/^Ronin/));
    const onItsWay = screen.queryByText('Collateral');
    act(() => ends.at(-1)?.({ finished: true }));

    expect(onItsWay).toBeNull();
    expect(screen.getByText('Collateral')).toBeTruthy();
  });

  it('opens the title the focus lands on', () => {
    draw();

    fireEvent.focusIn(link(/^Collateral/));

    expect(screen.getByText('Collateral')).toBeTruthy();
    expect(screen.queryByText(STORY)).toBeNull();
  });
});
