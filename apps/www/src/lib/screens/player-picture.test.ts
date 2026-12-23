import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { PlayerPicture } from './player-picture';

describe('PlayerPicture', () => {
  it('changes what it is given, and leaves the rest', () => {
    const picture = new PlayerPicture(new Texture(), { wide: 1, tall: 0.5, round: 0 });

    picture.play({ done: 0.7 });
    picture.play({ on: 0.2, bar: 0 });

    expect(picture.uniforms).toMatchObject({
      uDone: { value: 0.7 },
      uOn: { value: 0.2 },
      uBar: { value: 0 },
    });
  });
});
