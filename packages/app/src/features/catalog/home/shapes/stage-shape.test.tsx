import { Text } from '@kromatv/ui/kit';
import { sizedBy, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { drawInShell } from '../home-shell.fixture';
import { movieEntry, rowsOf } from '../row-entry.fixture';
import { StageShape } from './stage-shape.component';

const picked = [
  { entry: movieEntry('itm_1', 'Heat', { year: 1995 }), rank: 1, note: 'Because you like heists' },
  ...rowsOf(movieEntry('itm_2', 'Ronin', { year: 1998 })),
];

const draw = () =>
  drawInShell(
    <StageShape
      title="Picked for you"
      reason={null}
      lead={null}
      entries={picked}
      renderHeading={() => <Text>Picked for you</Text>}
    />,
  );

beforeAll(() => sizedBy(() => ({ width: 1440, height: 400 })));

beforeEach(() => {
  windowWidth(1440);
});

describe('what was picked for the viewer', () => {
  it('says why the first title is there', () => {
    draw();

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText('Because you like heists')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Heat, Because you like heists' })).toBeTruthy();
  });

  it('plays the title in view, or adds it to the list', () => {
    draw();

    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/watch/itm_1');
    expect(screen.getByRole('button', { name: 'Add to my list' })).toBeTruthy();
  });

  it('tells of the poster the focus lands on, beside the row of a wide page', () => {
    draw();

    fireEvent.focusIn(screen.getByRole('link', { name: 'Ronin' }));

    expect(screen.getByText('Ronin')).toBeTruthy();
    expect(screen.queryByText('Because you like heists')).toBeNull();
  });

  it('tells of the poster a pointer stops on', () => {
    draw();

    fireEvent.mouseMove(document);
    fireEvent.pointerOver(screen.getByRole('link', { name: 'Ronin' }), { pointerType: 'mouse' });

    expect(screen.getByText('1998')).toBeTruthy();
  });

  it('sets its words under one poster on a phone', () => {
    windowWidth(390);

    draw();

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText('1995')).toBeTruthy();
    expect(screen.queryByText('Ronin')).toBeNull();
  });
});
