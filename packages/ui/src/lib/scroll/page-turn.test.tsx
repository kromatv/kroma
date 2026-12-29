import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { FocusScreen } from '#ui/lib/focus/focus-screen.component';
import { press } from '#ui/remote-keys.fixture';
import { layout, wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { FocusScroll, FocusSlot } from './focus-scroll.component';
import type { ScreenMotion } from './page-turns';

const { clearPressGuard, render } = createInputTestHost();

const ROWS = ['Opening', 'New', 'For you', 'Top ten', 'Comedies', 'Series'];
const HIDDEN = '[style*="display: none"]';

fakeTimers();

afterEach(() => {
  clearPressGuard();
});

interface PageOptions {
  shown?: boolean;
  opening?: number;
}

const page = (motion: ScreenMotion, { shown = true, opening }: PageOptions = {}) => (
  <FocusScope>
    <FocusScreen shown={shown} motion={motion}>
      <FocusScroll offsetFromStart={160} opening={opening}>
        {ROWS.map((name, at) => (
          <FocusSlot key={name} at={at}>
            <Focusable label={name} autoFocus={at === 0} />
          </FocusSlot>
        ))}
      </FocusScroll>
    </FocusScreen>
  </FocusScope>
);

const drawn = () => ROWS.filter((name) => screen.queryByLabelText(name)?.closest(HIDDEN) === null);

describe('the rows of a page while its screen comes in', () => {
  it('are only the ones in view', () => {
    render(page('in'));

    pass(1000);

    expect(drawn()).toEqual(['Opening', 'New', 'For you']);
  });

  it('leave out what stands under a first row that fills the screen, and do not build it', () => {
    render(page('in', { opening: 1080 }));

    pass(1000);

    expect(drawn()).toEqual(['Opening']);
    expect(screen.queryByLabelText('New')).toBeNull();
  });

  it('go by the height a row had when it was last on the page', () => {
    const view = render(page('still'));
    const opening = screen.getByLabelText('Opening').parentElement ?? document.body;
    layout(opening, { width: 1920, height: 1080 });
    layout(opening, { width: 0, height: 0 });

    view.rerender(page('in'));

    expect(drawn()).toEqual(['Opening']);
  });

  it('are all there once it stands still, one after the other', () => {
    const view = render(page('in'));

    view.rerender(page('still'));
    pass(420);
    const first = drawn();
    pass(1000);

    expect(first).toHaveLength(4);
    expect(drawn()).toEqual(ROWS);
  });

  it('are all there at once on a screen that never moves', () => {
    render(page('still'));

    expect(drawn()).toEqual(ROWS);
  });

  it('stay while the screen gives way to another', () => {
    const view = render(page('still'));

    view.rerender(page('out'));
    pass(1000);

    expect(drawn()).toEqual(ROWS);
  });

  it('are drawn as the remote reaches them', () => {
    render(page('in'));
    pass(20);

    press('ArrowDown');
    press('ArrowDown');
    pass(20);

    expect(drawn()).toEqual(['Opening', 'New', 'For you', 'Top ten', 'Comedies']);
  });
});

describe('a page shown again', () => {
  it('leaves the focus where it was, and not on the control it first opened on', () => {
    const view = render(page('still'));
    pass(20);
    for (const _ of ROWS) {
      press('ArrowDown');
    }
    const left = ROWS.filter((name) => wearsRing(screen.getByLabelText(name)));

    view.rerender(page('in', { shown: false }));
    view.rerender(page('in'));
    view.rerender(page('still'));
    pass(1000);

    expect(left).toEqual(['Series']);
    expect(ROWS.filter((name) => wearsRing(screen.getByLabelText(name)))).toEqual(left);
  });
});
