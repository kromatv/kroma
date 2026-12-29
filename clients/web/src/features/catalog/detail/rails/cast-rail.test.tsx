import { declared } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { showOnTitlePage, titleServer } from '#web/features/catalog/detail/title-stage.fixture';
import { CastRail } from './cast-rail.component';

const ink = () => declared(screen.getByText('Zendaya'), 'color');

beforeEach(() => {
  titleServer();
});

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

it('goes on with the crew after the cast, each person under their job', async () => {
  await showOnTitlePage(
    <CastRail
      cast={[{ name: 'Zendaya', character: 'Chani' }]}
      crew={[
        { name: 'Denis Villeneuve', job: 'Director' },
        { name: 'Jon Spaihts', job: 'Screenplay' },
      ]}
    />,
  );

  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/people/denis-villeneuve',
    '/people/zendaya',
    '/people/jon-spaihts',
  ]);
  expect(screen.getByText('Director')).toBeTruthy();
  expect(screen.getByText('Writer')).toBeTruthy();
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
