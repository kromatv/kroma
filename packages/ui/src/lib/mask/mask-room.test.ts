import { describe, expect, it } from 'vitest';
import { maskRoom } from './mask-room';

describe('maskRoom', () => {
  it('reaches 24 px out on every side and pads the content back in by as much', () => {
    const { box, face } = maskRoom({ box: { marginTop: 40, margin: 4 }, face: { padding: 10 } });

    expect(box).toMatchObject({
      marginTop: 16,
      marginBottom: -20,
      marginStart: -20,
      marginEnd: -20,
    });
    expect(face).toEqual({
      padding: 10,
      paddingTop: 34,
      paddingBottom: 34,
      paddingStart: 34,
      paddingEnd: 34,
    });
  });

  it('grows a size stated in px by the room on both sides, and leaves any other', () => {
    const { box } = maskRoom({ box: { width: 100, maxHeight: 50, height: '50%' }, face: {} });

    expect(box).toMatchObject({ width: 148, maxHeight: 98, height: '50%' });
    expect(box).not.toHaveProperty('minWidth');
  });

  it('gives its room to a content that states no style', () => {
    const { box, face } = maskRoom({ face: undefined });

    expect(box).toEqual({ marginTop: -24, marginBottom: -24, marginStart: -24, marginEnd: -24 });
    expect(face).toEqual({ paddingTop: 24, paddingBottom: 24, paddingStart: 24, paddingEnd: 24 });
  });

  it('reads the last of a list of styles', () => {
    expect(maskRoom({ face: [{ paddingTop: 1 }, { paddingTop: 6 }] }).face.paddingTop).toBe(30);
  });
});
