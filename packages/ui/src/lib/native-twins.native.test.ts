// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useKeyGrace } from './keys/key-grace.hook';
import { useListCursorKeys } from './keys/list-cursor-keys.hook';
import { languageProps } from './language/language-props';
import { safeArea } from './layout/safe-area';
import { viewportPin } from './layout/viewport-pin';
import { pointerToCanvas } from './player/pointer-to-canvas';
import { GESTURE_SURFACE } from './pointer/gesture-surface';
import { lineScrollX } from './scroll/line-scroll';

it('gives a device none of the styles and handlers only a page reads', () => {
  const given = [safeArea.top, safeArea.bottom, viewportPin.pin, GESTURE_SURFACE];

  expect(given.flatMap(Object.keys)).toEqual([]);
});

it('names a language the way a device asks for it', () => {
  expect(languageProps('fr')).toEqual({ accessibilityLanguage: 'fr' });
});

it('draws no cursor in a list, and trusts every focus move to come from a key', () => {
  const list = { cursor: 'a', onStep: vi.fn(), onChoose: vi.fn(), onClose: vi.fn() };

  const { result } = renderHook(() => [useListCursorKeys(list), useKeyGrace(true)()]);

  expect(result.current).toEqual([undefined, true]);
});

it('takes the offset of a finger as it is, already in canvas units', () => {
  expect(pointerToCanvas(120, 960, 1920)).toBe(120);
});

it('counts a scroll from the start of the line, as a device already does', () => {
  expect(lineScrollX(40, 'rtl')).toBe(40);
});
