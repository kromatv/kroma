// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useLensOwner } from './use-lens-owner.hook';

const BOX = { x: 6, y: 6, width: 44, height: 44 };

it('keeps the same owner when an item claims the box it already has', () => {
  const { result } = renderHook(useLensOwner);
  act(() => result.current.claim('home', BOX));
  const before = result.current.owner;

  act(() => result.current.claim('home', { ...BOX }));

  expect(result.current.owner).toBe(before);
});
