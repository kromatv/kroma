import { withShapes } from '@kromatv/core';
import { expect, it } from 'vitest';
import { homeAsks } from './home-asks';
import { HOME_LAYOUTS } from './home-layouts';

const CLOCK = `utcOffset=${0 - new Date().getTimezoneOffset()}`;

const homeWith = (layouts: readonly string[]) =>
  `/api/home?view=card&layouts=${layouts.join('%2C')}&${CLOCK}`;

it('asks for the home and what was started', () => {
  expect(homeAsks('{"user":{"flags":{"newLayouts":false}}}')).toEqual([
    homeWith(HOME_LAYOUTS),
    '/api/continue',
  ]);
});

it('asks for the new layouts too when the account has them', () => {
  const [home] = homeAsks('{"user":{"flags":{"newLayouts":true}}}');

  expect(home).toBe(homeWith(withShapes(HOME_LAYOUTS)));
});
