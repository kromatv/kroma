import { act, fireEvent, render, screen } from '@testing-library/react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { createControl } from '#ui/lib/control/control';
import { layout, measuring, onScreen, wearsRing } from '#ui/testing';
import { sliderControl } from './slider-control';
import { Slider, type SliderProps } from './slider.component';

const TRACK = 216;

function draw(props: Partial<SliderProps> = {}, { remote = false } = {}) {
  const changed = vi.fn();
  const committed = vi.fn();
  const { container } = render(
    onScreen(
      <>
        {remote ? <Focusable label="Above" autoFocus onPress={() => {}} /> : null}
        <Slider
          label="Price"
          size="sm"
          onValueChange={changed}
          onValueCommit={committed}
          {...props}
        />
      </>,
      { remote },
    ),
  );
  return { changed, committed, container };
}

function thumbs(): HTMLElement[] {
  return screen.getAllByRole('slider');
}

function thumbAt(at: number): HTMLElement {
  const thumb = thumbs()[at];
  if (!thumb) {
    throw new Error(`no thumb ${at}`);
  }
  return thumb;
}

function key(name: string, at = 0) {
  fireEvent.keyDown(thumbAt(at), { key: name });
}

function press(name: string) {
  act(() => {
    const held = document.activeElement ?? document;
    held.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
  });
}

function mouse(kind: string, node: Element, at: { x: number; y: number; stamp: number }) {
  const event = new MouseEvent(kind, {
    bubbles: true,
    cancelable: true,
    clientX: at.x,
    clientY: at.y,
    button: 0,
    buttons: kind === 'mouseup' ? 0 : 1,
  });
  Object.defineProperty(event, 'timeStamp', { value: at.stamp });
  fireEvent(node, event);
}

function measured(container: Element, box = { width: TRACK, height: 40 }): Element {
  const hit = measuring(container);
  layout(hit, box);
  return hit;
}

const lastValue = (changed: ReturnType<typeof vi.fn>) => changed.mock.calls.at(-1)?.[0];

const lastReason = (changed: ReturnType<typeof vi.fn>) => changed.mock.calls.at(-1)?.[1]?.reason;

describe('Slider for assistive tech', () => {
  it('is one slider per thumb, each with its range and value', () => {
    draw({ defaultValue: [25, 50] });

    expect(
      thumbs().map((thumb) => [
        thumb.getAttribute('aria-valuemin'),
        thumb.getAttribute('aria-valuemax'),
        thumb.getAttribute('aria-valuenow'),
      ]),
    ).toEqual([
      ['0', '100', '25'],
      ['0', '100', '50'],
    ]);
  });

  it('names a lone thumb after the slider and each of several after its place', () => {
    draw({ defaultValue: [25, 50] });

    expect(thumbs().map((thumb) => thumb.getAttribute('aria-label'))).toEqual([
      'Price, 1 of 2',
      'Price, 2 of 2',
    ]);
  });

  it('says a vertical slider runs vertically', () => {
    draw({ orientation: 'vertical' });

    expect(thumbs()[0]?.getAttribute('aria-orientation')).toBe('vertical');
  });

  it('starts a slider given no value at its minimum', () => {
    draw({ min: 20 });

    expect(thumbs()[0]?.getAttribute('aria-valuenow')).toBe('20');
  });
});

describe('Slider under a keyboard', () => {
  it('steps the focused thumb with the arrows along the track', () => {
    const { changed } = draw({ defaultValue: [50] });

    key('ArrowRight');
    key('ArrowRight');
    key('ArrowLeft');

    expect(changed.mock.calls.map(([next]) => next)).toEqual([[51], [52], [51]]);
  });

  it('leaves the arrows across the track alone', () => {
    const { changed } = draw({ defaultValue: [50] });

    key('ArrowUp');
    key('ArrowDown');

    expect(changed).not.toHaveBeenCalled();
  });

  it('runs a vertical slider up from its minimum', () => {
    const { changed } = draw({ defaultValue: [50], orientation: 'vertical' });

    key('ArrowUp');

    expect(lastValue(changed)).toEqual([51]);
  });

  it('mirrors the arrows right to left', () => {
    const changed = vi.fn();
    render(
      onScreen(
        <Box dir="rtl">
          <Slider label="Price" size="sm" defaultValue={[50]} onValueChange={changed} />
        </Box>,
      ),
    );

    key('ArrowRight');

    expect(lastValue(changed)).toEqual([49]);
  });

  it('pages ten steps and jumps to either end', () => {
    const { changed } = draw({ defaultValue: [0.3], min: 0, max: 1, step: 0.1 });

    key('PageUp');
    key('Home');
    key('End');

    expect(changed.mock.calls.map(([next]) => next)).toEqual([[1], [0], [1]]);
  });

  it('reports a key by the action it took, and commits it', () => {
    const { changed, committed } = draw({ defaultValue: [50] });

    key('ArrowLeft');

    expect([lastReason(changed), committed.mock.calls]).toEqual(['decrement', [[[49]]]]);
  });

  it('never takes a thumb past its neighbour', () => {
    const { changed, committed } = draw({ defaultValue: [25, 50], step: 5 });

    key('End', 0);
    key('ArrowRight', 0);

    expect([changed.mock.calls, committed.mock.calls]).toEqual([
      [[[50, 50], expect.objectContaining({ reason: 'moveThumb' })]],
      [[[50, 50]]],
    ]);
  });

  it('holds a controlled value until the app moves it', () => {
    const { changed } = draw({ value: [40] });

    key('ArrowRight');

    expect([lastValue(changed), thumbs()[0]?.getAttribute('aria-valuenow')]).toEqual([[41], '40']);
  });
});

describe('a slider control', () => {
  it('moves by one step when a tool gives no count', () => {
    const { actions, state } = createControl(sliderControl, { defaultValue: [50] }, null);

    actions.increment(0);
    const up = state().value;
    actions.decrement(0);

    expect([up, state().value]).toEqual([[51], [50]]);
  });
});

describe('Slider under a remote', () => {
  it('steps the focused thumb on Left and Right instead of moving the focus', () => {
    const { changed } = draw({ defaultValue: [50] }, { remote: true });

    press('ArrowDown');
    press('ArrowRight');
    press('ArrowLeft');
    press('ArrowLeft');

    expect(changed.mock.calls.map(([next]) => next)).toEqual([[51], [50], [49]]);
  });

  it('lets Tab walk on from a thumb rather than step it', () => {
    draw({ defaultValue: [50] }, { remote: true });

    press('ArrowDown');
    press('Tab');

    expect(thumbAt(0).getAttribute('aria-valuenow')).toBe('50');
  });

  it('wears the ring on the thumb that holds the focus', () => {
    draw({ defaultValue: [50] }, { remote: true });

    press('ArrowDown');

    expect(wearsRing(thumbs()[0])).toBe(true);
  });

  it('hands Up and Down on a horizontal slider back to the navigator', () => {
    draw({ defaultValue: [50] }, { remote: true });

    press('ArrowDown');
    press('ArrowUp');

    expect(wearsRing(screen.getByLabelText('Above'))).toBe(true);
  });

  it('leaves a press the thumb cannot take to the navigator', () => {
    const passed = vi.fn(() => false);
    render(
      onScreen(
        <>
          <Focusable label="Above" autoFocus onPress={() => {}} />
          <FocusRegion onKey={passed}>
            <Slider label="Price" size="sm" defaultValue={[100]} />
          </FocusRegion>
        </>,
        { remote: true },
      ),
    );

    press('ArrowDown');
    press('ArrowRight');
    press('ArrowLeft');

    expect(passed.mock.calls).toEqual([['right']]);
  });
});

describe('Slider under a pointer', () => {
  it('takes the nearest thumb to a press on the track, and commits it on release', () => {
    const { changed, committed, container } = draw({ defaultValue: [10, 70] });
    const hit = measured(container);

    mouse('mousedown', hit, { x: 8 + 120, y: 20, stamp: 1000 });
    mouse('mouseup', hit, { x: 8 + 120, y: 20, stamp: 1010 });

    expect([lastValue(changed), lastReason(changed), committed.mock.calls]).toEqual([
      [10, 60],
      'track',
      [[[10, 60]]],
    ]);
  });

  it('carries the thumb with a drag and stops it at its neighbour', () => {
    const { changed, container } = draw({ defaultValue: [25, 50] });
    const hit = measured(container);

    mouse('mousedown', hit, { x: 8 + 50, y: 20, stamp: 1000 });
    mouse('mousemove', hit, { x: 8 + 180, y: 20, stamp: 1010 });

    expect([lastValue(changed), lastReason(changed)]).toEqual([[50, 50], 'drag']);
  });

  it('commits nothing for a press that moved nothing', () => {
    const { committed, container } = draw({ defaultValue: [50] });
    const hit = measured(container);

    mouse('mousedown', hit, { x: 8 + 100, y: 20, stamp: 1000 });
    mouse('mouseup', hit, { x: 8 + 100, y: 20, stamp: 1010 });

    expect(committed).not.toHaveBeenCalled();
  });

  it('sits at the minimum under a press on a track not laid out yet', () => {
    const { changed, container } = draw({ defaultValue: [50] });

    mouse('mousedown', measuring(container), { x: 100, y: 20, stamp: 1000 });

    expect(lastValue(changed)).toEqual([0]);
  });

  it('keeps a drag that a view around it asks for', () => {
    const taken = vi.fn();
    const changed = vi.fn();
    const { container } = render(
      onScreen(
        <View onMoveShouldSetResponder={() => true} onResponderGrant={taken}>
          <Slider label="Price" size="sm" defaultValue={[50]} onValueChange={changed} />
        </View>,
      ),
    );
    const hit = measured(container);

    mouse('mousedown', hit, { x: 8 + 100, y: 20, stamp: 1000 });
    mouse('mousemove', hit, { x: 8 + 180, y: 20, stamp: 1010 });

    expect([lastValue(changed), taken.mock.calls]).toEqual([[90], []]);
  });

  it('reads a vertical track from the bottom', () => {
    const { changed, container } = draw({ defaultValue: [50], orientation: 'vertical' });
    const hit = measured(container, { width: 40, height: TRACK });

    mouse('mousedown', hit, { x: 20, y: 8 + 20, stamp: 1000 });

    expect(lastValue(changed)).toEqual([90]);
  });

  it('reads a horizontal track from the right, right to left', () => {
    const changed = vi.fn();
    const { container } = render(
      onScreen(
        <Box dir="rtl">
          <Slider label="Price" size="sm" defaultValue={[50]} onValueChange={changed} />
        </Box>,
      ),
    );
    const hit = measured(container);

    mouse('mousedown', hit, { x: 8 + 20, y: 20, stamp: 1000 });

    expect(lastValue(changed)).toEqual([90]);
  });

  it('takes no press while disabled', () => {
    const { changed, container } = draw({ defaultValue: [50], disabled: true });
    const hit = measured(container);

    mouse('mousedown', hit, { x: 8 + 180, y: 20, stamp: 1000 });

    expect([changed.mock.calls, thumbs()[0]?.getAttribute('aria-disabled')]).toEqual([[], 'true']);
  });
});
