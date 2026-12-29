import { describe, expect, it } from 'vitest';
import { maskRoom } from './mask-room';

describe('maskRoom', () => {
  it('reaches 24 px out on every side and pads the content back in by as much', () => {
    const { box, room } = maskRoom({ box: { marginTop: 40, margin: 4 }, face: { padding: 10 } });

    expect(box).toMatchObject({
      marginTop: 16,
      marginBottom: -20,
      marginStart: -20,
      marginEnd: -20,
    });
    expect(room.padding).toBe(24);
  });

  it('grows a size stated in px by the room on both sides, and leaves any other', () => {
    const { box } = maskRoom({ box: { width: 100, maxHeight: 50, height: '50%' }, face: {} });

    expect(box).toMatchObject({ width: 148, maxHeight: 98, height: '50%' });
    expect(box).not.toHaveProperty('minWidth');
  });

  it('gives its room to a content that states no style', () => {
    const { box, room } = maskRoom({ face: undefined });

    expect(box).toEqual({ marginTop: -24, marginBottom: -24, marginStart: -24, marginEnd: -24 });
    expect(room).toEqual({ padding: 24 });
  });

  it('leaves the content as it was laid out, and grows around it when it grows', () => {
    const laidOut = [{ paddingTop: 6 }, { flexGrow: 1 }];

    const { room, face } = maskRoom({ face: laidOut });

    expect(face).toBe(laidOut);
    expect(room.flexGrow).toBe(1);
  });
});
