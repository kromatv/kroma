import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Arc } from './arc';

const arcOver = () =>
  new Arc([new Vector3(-1, 0, 0), new Vector3(0, 2, 0), new Vector3(1, 0, 0)], ['#f00', '#00f']);

describe('Arc', () => {
  it('goes from one end to the other, over what is between them', () => {
    const [thread] = arcOver().children;

    const box = thread && 'geometry' in thread ? thread.geometry : undefined;

    expect(box).toHaveProperty('parameters.path.v1', new Vector3(0, 2, 0));
    expect(arcOver().children).toHaveLength(2);
  });

  it('is a thread and a glow that dim together', () => {
    const arc = arcOver();

    arc.strength.value = 0.3;

    expect(
      arc.children.map((part) => ('material' in part ? part.material : undefined)),
    ).toMatchObject([
      { uniforms: { uSoft: { value: 0 }, uStrength: { value: 0.3 } } },
      { uniforms: { uSoft: { value: 1 }, uStrength: { value: 0.3 } } },
    ]);
  });

  it('gives back all that it is made of', () => {
    const arc = arcOver();
    const gone = vi.fn();
    for (const part of arc.children) {
      if ('geometry' in part && 'material' in part) {
        Reflect.apply(Reflect.get(Object(part.geometry), 'addEventListener'), part.geometry, [
          'dispose',
          gone,
        ]);
        Reflect.apply(Reflect.get(Object(part.material), 'addEventListener'), part.material, [
          'dispose',
          gone,
        ]);
      }
    }

    arc.dispose();

    expect(gone).toHaveBeenCalledTimes(4);
  });
});
