// @vitest-environment jsdom

import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { FocusScope } from './focus-scope.component';
import { FocusScreen } from './focus-screen.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const lit = (label: string) => wearsRing(screen.getByLabelText(label));

const press = (key: string) =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });

const pages = (front: 'films' | 'title') => (
  <FocusScope>
    <FocusScreen shown={front === 'films'}>
      <Focusable label="First film" autoFocus />
      <Focusable label="Second film" />
    </FocusScreen>
    {front === 'title' ? (
      <FocusScreen shown>
        <Focusable label="Details" />
        <Focusable label="Play" autoFocus />
      </FocusScreen>
    ) : null}
  </FocusScope>
);

describe('a screen kept behind another', () => {
  it('opens the one in front on the control it names', () => {
    const view = render(pages('films'));

    view.rerender(pages('title'));

    expect(lit('Play')).toBe(true);
  });

  it('gives the focus back to the control it was left on', () => {
    const view = render(pages('films'));
    press('ArrowDown');

    view.rerender(pages('title'));
    view.rerender(pages('films'));

    expect(lit('Second film')).toBe(true);
    expect(lit('First film')).toBe(false);
  });

  it('is out of reach of the remote while it is hidden', () => {
    const view = render(pages('films'));
    view.rerender(pages('title'));

    press('ArrowUp');
    press('ArrowUp');

    expect(lit('Details')).toBe(true);
  });
});
