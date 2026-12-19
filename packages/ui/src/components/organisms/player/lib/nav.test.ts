import { describe, expect, it } from 'vitest';
import { TV_FLAGS, WEB_FLAGS } from '#ui/components/organisms/player/types';
import { controlOrder } from './nav';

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

  it('offers AirPlay on neither shell until the shell turns it on', () => {
    expect(controlOrder(WEB_FLAGS, false)).not.toContain('airplay');
    expect(controlOrder(TV_FLAGS, false)).not.toContain('airplay');
  });

  it('puts AirPlay right after cast, before the window controls', () => {
    const row = controlOrder({ ...WEB_FLAGS, cast: true, airplay: true }, false);

    expect(row.slice(-4)).toEqual(['cast', 'airplay', 'pip', 'fullscreen']);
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
