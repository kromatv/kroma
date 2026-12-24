// @vitest-environment jsdom

import { declared } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { showOnTitlePage, titleServer } from '#web/features/catalog/detail/title-stage.fixture';
import { CastRail } from './cast-rail.component';

const ink = () => declared(screen.getByText('Zendaya'), 'color');

beforeEach(() => {
  titleServer();
});

afterEach(cleanup);

it('leads to the works of each person, under who they play', async () => {
  await showOnTitlePage(
    <CastRail
      cast={[
        { name: 'Timothée Chalamet', character: 'Paul' },
        { name: 'Zendaya', character: null },
      ]}
    />,
  );

  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/people/timothee-chalamet',
    '/people/zendaya',
  ]);
  expect(screen.getByText('Paul')).toBeTruthy();
});

it('draws the initials of someone with no portrait', async () => {
  await showOnTitlePage(<CastRail cast={[{ name: 'George MacKay', character: null }]} />);

  expect(screen.getAllByText('GM').length).toBeGreaterThan(0);
});

it('lights the name under the pointer', async () => {
  await showOnTitlePage(<CastRail cast={[{ name: 'Zendaya', character: null }]} />);
  const idle = ink();

  fireEvent.pointerEnter(screen.getByRole('link'));

  expect(ink()).not.toBe(idle);
});

it('leaves a long name a second line', async () => {
  await showOnTitlePage(
    <CastRail cast={[{ name: 'Stephen McKinley Henderson', character: null }]} />,
  );

  expect(declared(screen.getByText('Stephen McKinley Henderson'), '-webkit-line-clamp')).toBe('2');
});

it('is not there when nobody is known', async () => {
  await showOnTitlePage(<CastRail cast={[]} />);

  expect(screen.queryByRole('heading')).toBeNull();
});
