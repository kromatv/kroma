import { beforeEach, expect, it, vi } from 'vitest';
import { findByName, listNames, listPlaces } from './page-names';

const PRESSABLE = 'button, a';

beforeEach(() => {
  document.body.innerHTML =
    '<button aria-label="Add to my list">+</button><a> Play </a><button hidden>Hidden</button><button></button>';
  Element.prototype.checkVisibility = vi.fn(function isShown(this: Element) {
    return !this.hasAttribute('hidden');
  });
});

it('names what shows by its label, or by its text', () => {
  expect(listNames(PRESSABLE)).toEqual(['Add to my list', 'Play']);
});

it('gives the places with the names', () => {
  const place = { x: 0, y: 0, width: 0, height: 0 };

  expect(listPlaces(PRESSABLE)).toEqual([
    { name: 'Add to my list', place },
    { name: 'Play', place },
  ]);
});

it('finds the first one whose name matches, never a hidden one', () => {
  expect(findByName({ selector: PRESSABLE, source: '^Play$' })?.tagName).toBe('A');
  expect(findByName({ selector: PRESSABLE, source: '^Hidden$' })).toBeNull();
});
