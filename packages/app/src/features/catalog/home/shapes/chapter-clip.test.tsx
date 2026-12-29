import { press, sizedBy } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { drawInShell } from '../home-shell.fixture';
import { movieEntry, rowsOf } from '../row-entry.fixture';
import { clips, stageFilms, wait, watchClip, withClips } from '../title-clip.fixture';
import { ChapterShape } from './chapter-shape.component';

const heists = rowsOf(movieEntry('itm_heat', 'Heat'), movieEntry('itm_ronin', 'Ronin'));

const chapter = withClips(
  <ChapterShape
    title="Heists"
    reason={null}
    lead={null}
    entries={heists}
    renderHeading={() => null}
  />,
);

beforeAll(() => sizedBy(() => ({ width: 1440, height: 400 })));

beforeEach(() => {
  stageFilms();
});

it('plays the clip of its first title, with the button of its sound for as long', async () => {
  drawInShell(chapter);
  await wait(0);

  const film = await watchClip();

  expect(clips()).toEqual(['/api/items/itm_heat/preview']);
  press("Play the clip's sound");
  expect(film.muted).toBe(false);
  fireEvent.ended(film);
  expect(screen.queryByRole('button', { name: 'Mute the clip' })).toBeNull();
});

it('plays none while another page is over the home', async () => {
  drawInShell(chapter, { PageInFront: ({ children }) => children(false) });

  await wait(5000);

  expect(clips()).toEqual([]);
});
