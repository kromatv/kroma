import { metadata } from '@kromatv/client/test';
import { Button, Text } from '@kromatv/ui/kit';
import { sizedBy, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawInShell } from '../home-shell.fixture';
import type { RowEntry } from '../row-entry';
import { movieEntry, rowsOf } from '../row-entry.fixture';
import { StageShape } from './stage-shape.component';

const picked = [
  { entry: movieEntry('itm_1', 'Heat', { year: 1995 }), rank: 1, note: 'Because you like heists' },
  ...rowsOf(movieEntry('itm_2', 'Ronin', { year: 1998 })),
];

const named = (id: string, title: string) =>
  movieEntry(id, title, { metadata: metadata({ logoUrl: `/api/images/${title}.png` }) });

const drawnLogos = () =>
  [...document.querySelectorAll('img[src*=".png"]')].map((img) => img.getAttribute('src'));

function Picked({ entries }: Readonly<{ entries: RowEntry[] }>) {
  const [left, setLeft] = useState(entries);

  return (
    <>
      <StageShape
        title="Picked for you"
        reason={null}
        lead={null}
        entries={left}
        renderHeading={() => <Text>Picked for you</Text>}
      />
      <Button onPress={() => setLeft(entries.slice(0, 1))}>Watch the last one</Button>
    </>
  );
}

const draw = (entries: RowEntry[] = picked) => drawInShell(<Picked entries={entries} />);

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

  it('tells of the poster the focus lands on, beside the row of a wide page', async () => {
    draw();

    fireEvent.focusIn(screen.getByRole('link', { name: 'Ronin' }));

    expect(await screen.findByText('Ronin')).toBeTruthy();
    expect(screen.queryByText('Because you like heists')).toBeNull();
  });

  it('tells of the poster a pointer stops on', async () => {
    draw();

    fireEvent.mouseMove(document);
    fireEvent.pointerOver(screen.getByRole('link', { name: 'Ronin' }), { pointerType: 'mouse' });

    expect(await screen.findByText('1998')).toBeTruthy();
  });

  it('draws the logo of one title, never two over each other', async () => {
    draw(rowsOf(named('itm_1', 'Heat'), named('itm_2', 'Ronin')));
    fireEvent.load(screen.getByRole('img', { name: 'Heat' }));

    fireEvent.focusIn(screen.getByRole('link', { name: 'Ronin' }));

    await vi.waitFor(() =>
      expect(drawnLogos()).toEqual([expect.stringContaining('/api/images/Ronin.png')]),
    );
  });

  it('fetches the logos of the titles that come next before they are asked for', () => {
    vi.stubGlobal('requestIdleCallback', (run: () => void) => run());
    const fetched = vi.spyOn(HTMLImageElement.prototype, 'src', 'set');

    draw(rowsOf(named('itm_1', 'Heat'), named('itm_2', 'Ronin'), movieEntry('itm_3', 'Thief')));

    expect(drawnLogos()).toEqual([expect.stringContaining('/api/images/Heat.png')]);
    expect(fetched.mock.calls).toContainEqual([expect.stringContaining('/api/images/Ronin.png')]);
  });

  it('sets its words under one poster on a phone', () => {
    windowWidth(390);

    draw();

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText('1995')).toBeTruthy();
    expect(screen.getByText('Ronin').closest('[aria-hidden="true"]')).toBeTruthy();
  });

  it('plays the poster brought to the middle of a phone', () => {
    windowWidth(390);
    draw();

    fireEvent.focusIn(screen.getByRole('link', { name: 'Ronin' }));

    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/watch/itm_2');
    expect(screen.getByText('Ronin').closest('[aria-hidden="true"]')).toBeNull();
  });

  it.each([390, 1440])(
    'tells of the title that is left when the one in view goes, %i wide',
    async (width) => {
      windowWidth(width);
      draw();
      fireEvent.focusIn(screen.getByRole('link', { name: 'Ronin' }));

      fireEvent.click(screen.getByRole('button', { name: 'Watch the last one' }));

      expect(await screen.findByText('Because you like heists')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/watch/itm_1');
    },
  );
});
