// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { hostClip } from './host-clip';
import { hostRect } from './host-rect';

it('has no box and cuts no text where a component drew no element', () => {
  expect([hostRect({}), hostClip({})]).toEqual([null, null]);
});
