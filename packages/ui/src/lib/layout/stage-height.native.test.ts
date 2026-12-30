import { beforeEach, expect, it, vi } from 'vitest';
import { stageHeight } from './fit-stage';

const rn = vi.hoisted(() => ({ isTV: true, width: 1920, height: 1080 }));

vi.mock('react-native', () => ({
  Dimensions: { get: () => ({ width: rn.width, height: rn.height }) },
  Platform: {
    get isTV() {
      return rn.isTV;
    },
  },
}));

beforeEach(() => {
  Object.assign(rn, { isTV: true, width: 1920, height: 1080 });
});

it.each([
  [1920, 1080, 1080],
  [3840, 2160, 1080],
  [1280, 800, 1200],
])('is what a television of %i by %i shows', (width, height, tall) => {
  Object.assign(rn, { width, height });

  expect(stageHeight()).toBe(tall);
});

it('is the design canvas on a phone', () => {
  Object.assign(rn, { isTV: false, width: 390, height: 844 });

  expect(stageHeight()).toBe(1080);
});
