import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { declared, layout, onScreen } from '#ui/testing';
import { ClampedText } from './clamped-text.component';

const SYNOPSIS = 'A blade runner must pursue four replicants.';

const seen = () => screen.getByText(SYNOPSIS, { ignore: '[aria-hidden]' });
const whole = () => screen.getByText(SYNOPSIS, { ignore: ':not([aria-hidden])' });

function open(lines?: number) {
  const onCut = vi.fn();
  render(
    onScreen(
      <ClampedText lines={lines} onCut={onCut}>
        {SYNOPSIS}
      </ClampedText>,
    ),
  );
  return onCut;
}

it.each([
  [undefined, '3'],
  [5, '5'],
])('holds the text it shows to its lines, and not the one it measures', (lines, held) => {
  open(lines);

  expect(declared(seen(), '-webkit-line-clamp')).toBe(held);
  expect(declared(whole(), '-webkit-line-clamp')).toBeNull();
});

it.each([
  [200, true],
  [62, true],
  [61, false],
  [60, false],
])('tells a text %i high from the 60 its lines hold', (height, cut) => {
  const onCut = open();

  layout(seen(), { height: 60 });
  layout(whole(), { height });

  expect(onCut.mock.calls).toEqual([[cut]]);
});

it('says nothing before both are measured, whichever comes first', () => {
  const onCut = open();

  layout(whole(), { height: 200 });
  const early = onCut.mock.calls.length;
  layout(seen(), { height: 60 });

  expect(early).toBe(0);
  expect(onCut).toHaveBeenCalledExactlyOnceWith(true);
});

it('says so again when a new width makes the lines hold it', () => {
  const onCut = open();
  layout(seen(), { height: 60 });
  layout(whole(), { height: 200 });

  layout(whole(), { height: 60 });

  expect(onCut).toHaveBeenLastCalledWith(false);
});
