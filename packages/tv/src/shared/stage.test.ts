import { expect, it } from 'vitest';
import { installStage } from './stage';

it('installs nothing where there is no page to fit', () => {
  expect(installStage).not.toThrow();
});
