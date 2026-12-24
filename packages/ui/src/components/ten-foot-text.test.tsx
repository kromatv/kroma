// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import { KitProvider } from '#ui/configure';
import { writtenSize } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Badge } from './atoms/badge';
import { Chip } from './atoms/chip';
import { AddTile } from './molecules/add-tile';
import { CategoryTile } from './molecules/category-tile';
import { ListRow } from './molecules/list-row';
import { MediaCard } from './molecules/media-card';
import { PersonCard } from './molecules/person-card';
import { PosterCard } from './molecules/poster-card';
import { TINT } from './molecules/poster-card/poster-card.fixtures';
import { Dialog } from './organisms/dialog';
import { Menu } from './organisms/menu';
import { ReactionPicker } from './organisms/reaction-picker';
import { SplashBackdrop } from './organisms/splash-backdrop';

const SMALLEST_READ_ACROSS_A_ROOM = 23;
const CHARACTER = 'Chani';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const noop = () => {};

const onTelevision = (screenful: ReactNode) =>
  render(<KitProvider config={{ formFactor: 'tv', remote: true }}>{screenful}</KitProvider>);

const sizeOf = (words: string) => Math.min(...screen.getAllByText(words).map(writtenSize));

it.each<[string, ReactNode, string[]]>([
  [
    'a badge',
    <Badge key="badge" size="tv">
      4K
    </Badge>,
    ['4K'],
  ],
  ['a chip', <Chip key="chip" size="tv" label="Drama" count={7} />, ['Drama', '7']],
  ['a tile that adds', <AddTile key="add" label="Add a profile" />, ['Add a profile']],
  [
    'a category',
    <CategoryTile key="category" size="tv" label="Drama" meta="12 titles" />,
    ['Drama', '12 titles'],
  ],
  [
    'a row',
    <ListRow.Root key="row" size="tv">
      <ListRow.Label>Language</ListRow.Label>
      <ListRow.Hint>French</ListRow.Hint>
    </ListRow.Root>,
    ['Language', 'French'],
  ],
  [
    'a wide card',
    <MediaCard key="wide" title="Sintel" overline="Film" art={null} tint={TINT} />,
    ['Sintel', 'Film'],
  ],
  [
    'a poster',
    <PosterCard key="poster" title="Dune" overline="Film" art={null} tint={TINT} />,
    ['Dune', 'Film'],
  ],
  [
    'a poster with its words under it',
    <PosterCard
      key="under"
      title="Season 1"
      overline="2021"
      art={null}
      tint={TINT}
      caption="under"
    />,
    ['Season 1', '2021'],
  ],
  [
    'a person',
    <PersonCard key="person" size="tv" name="Zendaya" role={CHARACTER} />,
    ['Zendaya', CHARACTER],
  ],
  [
    'a dialog',
    <Dialog.Root key="dialog" open title="Delete chat?" description="It cannot be undone.">
      <ListRow.Root>
        <ListRow.Label>Delete</ListRow.Label>
      </ListRow.Root>
    </Dialog.Root>,
    ['Delete chat?', 'It cannot be undone.', 'Delete'],
  ],
  [
    'a menu',
    <Menu.Root key="menu" label="Account" presentation="dialog" defaultOpen>
      <Menu.Trigger />
      <Menu.Item onSelect={noop}>Sign out</Menu.Item>
    </Menu.Root>,
    ['Account', 'Sign out'],
  ],
  [
    'a rating',
    <ReactionPicker.Root key="rating" label="Rate" defaultOpen>
      <ReactionPicker.Trigger icon="thumb-up" />
      <ReactionPicker.Item value="love" icon="heart" label="Love" />
    </ReactionPicker.Root>,
    ['Love'],
  ],
  [
    'the name of an artwork',
    <SplashBackdrop
      key="splash"
      covers={[{ url: '/a.webp', caption: 'Alien · 1979', eyebrow: 'Film' }]}
    />,
    ['Alien · 1979', 'Film'],
  ],
])('sets %s in letters read across a room', (_, screenful, words) => {
  onTelevision(screenful);

  for (const word of words) {
    expect(sizeOf(word), word).toBeGreaterThanOrEqual(SMALLEST_READ_ACROSS_A_ROOM);
  }
});
