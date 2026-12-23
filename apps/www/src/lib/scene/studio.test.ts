// @vitest-environment jsdom
import { Mesh, PMREMGenerator, type Scene, WebGLRenderTarget } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rendererByHand } from './renderer.fixture';
import { studio } from './studio';

afterEach(() => vi.restoreAllMocks());

describe('studio', () => {
  it('is a dark room with lamps that all look at the middle', () => {
    const room = new WebGLRenderTarget(1, 1);
    let lamps: Scene['children'] = [];
    vi.spyOn(PMREMGenerator.prototype, 'fromScene').mockImplementation(({ children }) => {
      lamps = children;
      return room;
    });
    vi.spyOn(PMREMGenerator.prototype, 'dispose').mockReturnValue(undefined);
    const seen = vi.fn();

    rendererByHand({ wide: 1, tall: 1 }).asked((gl) => seen(studio(gl)));

    expect(seen).toHaveBeenCalledWith(room.texture);
    expect(lamps).toHaveLength(5);
    for (const lamp of lamps) {
      const ahead = lamp.getWorldDirection(lamp.position.clone());
      expect(lamp).toBeInstanceOf(Mesh);
      expect(ahead.dot(lamp.position.clone().normalize())).toBeCloseTo(-1, 5);
    }
  });
});
