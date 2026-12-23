import { describe, expect, it } from 'vitest';
import { TV_FLAGS, WEB_FLAGS } from '#ui/components/organisms/player/types';
import { chromeEdge, controlOrder, controlSlot } from './nav';

describe('controlOrder', () => {
  it('always begins with the transport trio', () => {
    const row = controlOrder(TV_FLAGS, false);
    expect(row.slice(0, 3)).toEqual(['rewind', 'play', 'forward']);
  });

  it('omits every flagged control on TV (no volume / pip / fullscreen stops)', () => {
    expect(controlOrder(TV_FLAGS, false)).toEqual([
      'rewind',
      'play',
      'forward',
      'subtitles',
      'audio',
      'settings',
    ]);
  });

  it('includes volume / pip / fullscreen on web, in visual order', () => {
    expect(controlOrder(WEB_FLAGS, false)).toEqual([
      'rewind',
      'play',
      'forward',
      'volume',
      'subtitles',
      'audio',
      'settings',
      'pip',
      'fullscreen',
    ]);
  });

  it('inserts "next" right after the transport trio when there is a next episode', () => {
    const row = controlOrder(TV_FLAGS, true);
    expect(row[3]).toBe('next');
    expect(controlOrder(WEB_FLAGS, true).indexOf('next')).toBe(3);
  });

  it('leaves the track pickers out of a clip that has no tracks to pick', () => {
    const row = controlOrder({ ...WEB_FLAGS, tracks: false }, false);

    expect(row).not.toContain('subtitles');
    expect(row).not.toContain('audio');
    expect(row).toContain('settings');
  });

  it('puts the one cast control right after settings, before the window controls', () => {
    const row = controlOrder({ ...WEB_FLAGS, cast: true }, false);

    expect(row.slice(-4)).toEqual(['settings', 'cast', 'pip', 'fullscreen']);
    expect(controlOrder(TV_FLAGS, false)).not.toContain('cast');
  });

  it('honors individual flags independently', () => {
    const row = controlOrder(
      { volume: true, pip: false, fullscreen: true, pointer: true, arrowSeek: true },
      false,
    );
    expect(row).toContain('volume');
    expect(row).not.toContain('pip');
    expect(row).toContain('fullscreen');
  });
});

describe('controlSlot', () => {
  it('keeps the place of a control that arrives late', () => {
    expect([controlSlot('forward'), controlSlot('next'), controlSlot('volume')]).toEqual([2, 3, 4]);
    expect([controlSlot('settings'), controlSlot('cast'), controlSlot('pip')]).toEqual([7, 8, 9]);
  });
});

describe('chromeEdge', () => {
  const controls = controlOrder(TV_FLAGS, false);

  it('puts the chrome away with Up from the back button, and with nothing else there', () => {
    expect(chromeEdge({ direction: 'up', spot: 'back', controls })).toBe('hide');
    expect(chromeEdge({ direction: 'down', spot: 'back', controls })).toBeNull();
  });

  it('raises the sheet with Down from any control of the row', () => {
    const edges = controls.map((spot) => chromeEdge({ direction: 'down', spot, controls }));

    expect(new Set(edges)).toEqual(new Set(['sheet']));
  });

  it.each(['up', 'left', 'right'] as const)(
    'leaves %s on the row to the navigator',
    (direction) => {
      expect(chromeEdge({ direction, spot: 'play', controls })).toBeNull();
    },
  );

  it.each(['progress', 'skip', 'pip', null] as const)(
    'leaves Down to the navigator from %s, which is not on the row',
    (spot) => {
      expect(chromeEdge({ direction: 'down', spot, controls })).toBeNull();
    },
  );
});
