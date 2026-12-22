// @vitest-environment jsdom

import { Sidebar } from '@kromatv/ui/kit';
import { declared, onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, expect, it } from 'vitest';
import { measure } from './measure.fixture';
import {
  DetailSkeleton,
  ListSkeleton,
  PageSkeleton,
  RailSkeleton,
  SkeletonRow,
} from './skeleton.component';

function show(page: ReactElement) {
  const { container } = render(onScreen(<Sidebar.Root>{page}</Sidebar.Root>));
  measure(1200);
  return container;
}

const posters = (page: ReactElement) => show(page).querySelectorAll('[aria-hidden="true"]').length;

const cards = (page: ReactElement) =>
  [...show(page).querySelectorAll('div')].filter((box) => declared(box, 'height') === '112px');

afterEach(cleanup);

it('stands a card in for each row a list expects, at the height it gives', () => {
  expect(cards(<ListSkeleton count={4} height={112} />)).toHaveLength(4);
});

it('stops at six cards for a longer list', () => {
  expect(cards(<ListSkeleton count={40} height={112} />)).toHaveLength(6);
});

it('keeps what stands over a list while the list loads', () => {
  show(
    <ListSkeleton count={1} height={112}>
      <p>Modules</p>
    </ListSkeleton>,
  );

  expect(screen.getByText('Modules')).toBeTruthy();
});

it('stands posters in for a grid, seven unless told', () => {
  expect(posters(<SkeletonRow count={3} />)).toBe(3);
  cleanup();
  expect(posters(<SkeletonRow />)).toBe(7);
});

it('stands posters in for a rail, seven unless told', () => {
  expect(posters(<RailSkeleton count={3} />)).toBe(3);
  cleanup();
  expect(posters(<RailSkeleton />)).toBe(7);
});

it('stands in for a page of three rails, or for one without any', () => {
  expect(posters(<PageSkeleton />)).toBe(21);
  cleanup();
  expect(posters(<PageSkeleton rails={0} />)).toBe(0);
});

it("stands in for a title's page, down to its first rail", () => {
  expect(posters(<DetailSkeleton />)).toBe(6);
});
