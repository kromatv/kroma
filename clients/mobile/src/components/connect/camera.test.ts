import { expect, it } from 'vitest';
import { camera } from './camera';

it('is missing, not a crash, in a build without the camera module', () => {
  expect(camera).toBeNull();
});
