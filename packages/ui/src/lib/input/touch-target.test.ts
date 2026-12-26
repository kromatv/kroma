import { expect, it } from 'vitest';
import { fingerReach } from './touch-target';

it('grows nothing where no finger drives the device', () => {
  expect(fingerReach(20, 20)).toBeUndefined();
});
