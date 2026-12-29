// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { press, pressBesidePanel, pressKey } from './testing-press';

const heard = vi.fn();
const keep = (event: Event) => event.preventDefault();

afterEach(() => heard.mockClear());

describe('press', () => {
  it('takes the control on top when a dialog says the same word as the page under it', () => {
    render(
      ['page', 'dialog'].map((at) => (
        <button key={at} onClick={() => heard(at)}>
          Close
        </button>
      )),
    );

    press('Close');

    expect(heard.mock.calls).toEqual([['dialog']]);
  });

  it('fails where there is nothing to press, instead of pressing nothing', () => {
    expect(() => press(undefined)).toThrow('nothing to press');
    expect(() => press('Close')).toThrow('Close');
  });
});

describe('pressBesidePanel', () => {
  it('presses the page around the panel on top, which has no name', () => {
    render(
      ['sheet', 'dialog'].map((under) => (
        <button key={under} type="button" aria-hidden tabIndex={-1} onClick={() => heard(under)} />
      )),
    );

    pressBesidePanel();

    expect(heard.mock.calls).toEqual([['dialog']]);
  });

  it('fails with no panel to press beside, and with no page at all', () => {
    expect(pressBesidePanel).toThrow('nothing to press');

    vi.stubGlobal('document', undefined);
    expect(pressBesidePanel).toThrow('nothing to press');
    vi.unstubAllGlobals();
  });
});

it('presses a key as often as asked, and says whether a control kept it', () => {
  document.addEventListener('keydown', heard);

  const left = pressKey('ArrowDown', 3);
  document.addEventListener('keydown', keep);
  const kept = !pressKey('Enter');
  document.removeEventListener('keydown', keep);
  document.removeEventListener('keydown', heard);

  expect(heard).toHaveBeenCalledTimes(4);
  expect({ left, kept }).toEqual({ left: true, kept: true });
});
