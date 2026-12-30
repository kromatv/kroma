import { describe, expect, it } from 'vitest';
import { haloRoom } from './halo-room.ios';

describe('the room a halo needs on an iPhone', () => {
  it('grows the box by the halo and takes as much off its margins, so nothing moves', () => {
    expect(haloRoom(null)).toEqual({
      marginTop: -8,
      marginBottom: -8,
      marginStart: -8,
      marginEnd: -8,
      paddingTop: 8,
      paddingBottom: 8,
      paddingStart: 8,
      paddingEnd: 8,
    });
  });

  it('adds itself to the margins and the paddings a style already has', () => {
    const room = haloRoom([{ margin: 4, marginTop: 14 }, { paddingHorizontal: 6 }]);

    expect(room).toMatchObject({
      marginTop: 6,
      marginBottom: -4,
      paddingStart: 14,
      paddingTop: 8,
    });
  });

  it('leaves a side alone whose margin is no number', () => {
    const room = haloRoom({ marginStart: 'auto', marginBottom: 12 });

    expect(room).not.toHaveProperty('marginStart');
    expect(room).not.toHaveProperty('paddingStart');
    expect(room).toMatchObject({ marginBottom: 4, paddingBottom: 8 });
  });
});
