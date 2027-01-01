import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { expect, it } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable/focusable.component';
import { onScreen, wearsRing } from '#ui/testing';
import { useFocusArrival } from './focus-arrival.hook';
import type { FocusDirection } from './focus-platform';
import { FocusColumn } from './focus-scope.component';

let arrive: (direction: FocusDirection) => void = () => {};

function Chrome() {
  const arrival = useFocusArrival();
  useEffect(() => {
    arrive = arrival;
  }, [arrival]);
  return null;
}

const results = () =>
  onScreen(
    <FocusColumn>
      <Chrome />
      <Focusable label="Paper Boats" onPress={() => {}} />
      <Focusable label="Copper Moon" onPress={() => {}} />
    </FocusColumn>,
    { remote: true },
  );

const ringed = () =>
  screen
    .getAllByRole('button')
    .filter(wearsRing)
    .map((button) => button.getAttribute('aria-label'));

it('places the ring on the first title with the press that leaves the letters', () => {
  render(results());

  act(() => arrive('down'));

  expect(ringed()).toEqual(['Paper Boats']);
});

it('shows the ring where it stood when the letters were only visited', () => {
  render(results());
  act(() => arrive('down'));

  act(() => arrive('down'));

  expect(ringed()).toEqual(['Paper Boats']);
});
