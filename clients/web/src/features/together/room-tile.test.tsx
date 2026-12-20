import { createTranslator } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { listedRoom } from '#web/features/together/listed-room.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { roomTile } from './room-tile';

const parts = { t: createTranslator('en'), artOf: () => '/backdrop', open: () => undefined };

const tileOf = (names: readonly string[]) =>
  roomTile(listedRoom('room-1', 'm1', names), mediaItem({ id: 'm1' }), parts);

describe('the tile of a room', () => {
  it('names the title the room plays, on its art', () => {
    const tile = tileOf(['Ana']);

    expect(tile).toMatchObject({ key: 'room-1', title: 'Dune', art: '/backdrop' });
  });

  it('names the show of an episode the room plays', () => {
    const item = mediaItem({ id: 'e1', kind: 'episode', showTitle: 'Severance', season: 1 });

    const tile = roomTile(listedRoom('room-1', 'e1', ['Ana']), item, parts);

    expect(tile.title).toBe('Severance');
  });

  it('says who watches when one person does', () => {
    expect(tileOf(['Ana']).detail).toBe('Ana is watching');
  });

  it('names both people when two watch', () => {
    expect(tileOf(['Ana', 'Léo']).detail).toBe('Ana and Léo are watching');
  });

  it('names the first and counts the others when more watch', () => {
    expect(tileOf(['Ana', 'Léo', 'Max', 'Ben']).detail).toBe('Ana and 3 others are watching');
  });

  it('says nothing of who watches a room nobody is in', () => {
    expect(tileOf([]).detail).toBe('');
  });

  it('opens its room when pressed', () => {
    const open = vi.fn();

    roomTile(listedRoom('room-7', 'm1', ['Ana']), mediaItem({ id: 'm1' }), {
      ...parts,
      open,
    }).onPress();

    expect(open).toHaveBeenCalledWith('room-7');
  });
});
