import { describe, expect, it, vi } from 'vitest';
import { fakeChip } from './chip.fixture';
import { FILM } from './film.fixture';
import { openReel } from './reel';

function opened(answers?: Parameters<typeof fakeChip>[0]) {
  const chip = fakeChip(answers);
  const reel = openReel(chip.gl, FILM);
  const kept = [...chip.calls];
  chip.calls.length = 0;
  return { ...chip, reel, kept };
}

describe('a film on the chip', () => {
  it('draws its steps in order, each at the size of what it draws into', () => {
    const { reel, told } = opened();

    reel.draw(3);

    expect(told('viewport', 'clear', 'blendFunc', 'drawElements')).toEqual([
      ['viewport', 0, 0, 8, 4],
      ['clear', 'COLOR_BUFFER_BIT'],
      ['blendFunc', 'ONE', 'ONE'],
      ['drawElements', 'TRIANGLES', 3, 'UNSIGNED_SHORT', 0],
      ['viewport', 0, 0, 640, 360],
      ['blendFunc', 'ZERO', 'SRC_ALPHA'],
      ['drawElements', 'TRIANGLES', 3, 'UNSIGNED_SHORT', 0],
    ]);
  });

  it('hands each step the numbers of the second', () => {
    const { reel, told } = opened();

    reel.draw(2.5);

    expect(told('uniform1fv', 'uniform2fv', 'uniform2f')).toEqual([
      ['uniform1fv', 'uSky', Float32Array.of(25)],
      ['uniform2f', 'uView', 8, 4],
      ['uniform2fv', 'uDoor', Float32Array.of(25, 2)],
      ['uniform2f', 'uView', 640, 360],
    ]);
  });

  it('leaves out a step that has no strength left, and still empties its picture', () => {
    const { reel, told } = opened();

    reel.draw(4);

    expect(told('clear')).toHaveLength(1);
    expect(told('drawElements')).toHaveLength(1);
  });

  it('asks the chip for nothing that a program has no use for', () => {
    const { reel, told } = opened({ unused: ['uSky', 'aTone'] });

    reel.draw(3);

    expect(told('uniform1fv')).toEqual([]);
    expect(told('vertexAttribPointer')).toHaveLength(2);
  });

  it('keeps a picture that repeats and is seen from far away in all its sizes', () => {
    const { kept } = opened();
    const named = (name: string) => kept.filter(([called]) => called === name);

    expect(named('generateMipmap')).toHaveLength(1);
    expect(named('texParameteri')).toContainEqual([
      'texParameteri',
      'TEXTURE_2D',
      'TEXTURE_WRAP_S',
      'REPEAT',
    ]);
  });

  it('uses every program once as it opens, so that none is new to the chip during the film', () => {
    const { kept } = opened();

    expect(kept.filter(([name]) => name === 'drawElements')).toHaveLength(2);
  });

  it('says how long the hardest second takes, from the better of two', () => {
    const { reel, told } = opened();

    vi.spyOn(performance, 'now')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(30)
      .mockReturnValueOnce(30)
      .mockReturnValueOnce(34);

    expect(reel.tryOut()).toBe(4);
    expect(told('readPixels').map((call) => call.slice(1, 5))).toEqual([
      [0, 0, 1, 1],
      [0, 0, 1, 1],
    ]);
  });

  it('is refused with the words of the chip when a program does not link', () => {
    expect(() => opened({ linked: false })).toThrow('program refused: no such uniform line 3');
  });
});
