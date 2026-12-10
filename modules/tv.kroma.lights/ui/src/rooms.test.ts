import { describe, expect, it } from 'vitest';
import type { HueGroup, Placed, Rule } from './api.gen';
import { lightOf, roomChoices, roomsOf } from './rooms';

const placed = (name: string, room: string | null): Placed => ({ id: name, name, room, seenAt: 1 });

const group = (id: string, name: string): HueGroup => ({ id, name, scenes: [] });

const RULE: Rule = {
  id: 1,
  room: 'Salon',
  event: 'started',
  light: 'g9',
  lightName: 'Lounge',
  brightness: 10,
  seconds: 3,
};

describe('roomsOf', () => {
  it('groups the televisions by room, sorted, and leaves out those with none', () => {
    const devices = [
      placed('TV', 'Salon'),
      placed('Apple TV', 'Chambre'),
      placed('Old TV', null),
      placed('Projector', 'Salon'),
    ];

    expect(roomsOf(devices)).toEqual([
      { name: 'Chambre', televisions: ['Apple TV'] },
      { name: 'Salon', televisions: ['TV', 'Projector'] },
    ]);
  });
});

describe('lightOf', () => {
  it('keeps the lights the room rules already use', () => {
    expect(lightOf('Salon', [group('g1', 'Salon')], [RULE])).toBe('g9');
  });

  it('picks the Hue room named like the room, whatever its case', () => {
    const groups = [group('g1', 'Chambre'), group('g2', ' salon ')];

    expect(lightOf('Salon', groups, [])).toBe('g2');
  });

  it('falls back to the only Hue room, then to none', () => {
    expect(lightOf('Salon', [group('g1', 'Living')], [])).toBe('g1');
    expect(lightOf('Salon', [group('g1', 'Living'), group('g2', 'Office')], [])).toBe('');
  });
});

describe('roomChoices', () => {
  it('offers the rooms in use first, then the common ones not used yet', () => {
    const rooms = [{ name: 'Salon', televisions: ['TV'] }];

    expect(roomChoices(rooms, ['Chambre', 'Salon', 'Bureau'])).toEqual([
      'Salon',
      'Chambre',
      'Bureau',
    ]);
  });
});
