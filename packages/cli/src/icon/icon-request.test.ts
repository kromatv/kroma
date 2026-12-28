import { expect, it } from 'vitest';
import { asksForSomething, iconRequest } from './icon-request';

it('reads the numbers out of what was typed', () => {
  const request = iconRequest({ icon: 'bell', size: '60', turn: '-12.5', stroke: undefined });

  expect(request).toEqual({ icon: 'bell', size: 60, turn: -12.5 });
  expect(asksForSomething(request)).toBe(true);
});

it('asks for nothing when no option was given', () => {
  expect(asksForSomething(iconRequest({ icon: undefined, size: undefined }))).toBe(false);
});

it.each([
  [{ size: 'big' }, '--size takes a number from 5 to 150'],
  [{ size: '4' }, '--size takes a number from 5 to 150'],
  [{ angle: '361' }, '--angle takes a number from 0 to 360'],
  [{ grain: '101' }, '--grain takes a number from 0 to 100'],
  [{ size: '4', grain: '101' }, '150\n--grain takes a number from 0 to 100'],
])('refuses %j and says what it takes', (typed, message) => {
  expect(() => iconRequest(typed)).toThrow(message);
});
