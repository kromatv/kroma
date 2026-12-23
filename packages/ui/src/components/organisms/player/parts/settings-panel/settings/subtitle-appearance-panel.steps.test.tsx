// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SUB_APPEARANCE,
  type SubtitleAppearance,
} from '#ui/components/organisms/player/lib/subtitle-appearance';
import { onScreen } from '#ui/testing';
import { SubtitleAppearancePanel } from './subtitle-appearance-panel.component';

afterEach(cleanup);

function panel(over: Partial<SubtitleAppearance> = {}) {
  const onAppearanceChange = vi.fn();
  render(
    onScreen(
      <SubtitleAppearancePanel
        appearance={{ ...DEFAULT_SUB_APPEARANCE, ...over }}
        onAppearanceChange={onAppearanceChange}
      />,
      { remote: true },
    ),
  );
  return onAppearanceChange;
}

function press(key: string) {
  act(() => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  });
}

const click = (name: string) => fireEvent.click(screen.getByLabelText(name));
const focused = () => document.activeElement?.getAttribute('aria-label');

const VISIBLE = { bgOpacity: 50, windowOpacity: 50 };

describe('a step in the subtitle appearance', () => {
  it.each<[string, Partial<SubtitleAppearance>, Partial<SubtitleAppearance>]>([
    ['Size', { size: 'md' }, { size: 'lg' }],
    ['Color', { color: '#FFFFFF' }, { color: '#000000' }],
    ['Edge', { edge: 'none' }, { edge: 'raised' }],
    ['Font', { font: 'casual' }, { font: 'cursive' }],
    ['Opacity', { opacity: 50 }, { opacity: 60 }],
    ['Background opacity', { bgOpacity: 50 }, { bgOpacity: 55 }],
    ['Background color', { bgColor: '#000000' }, { bgColor: '#FF0000' }],
    ['Window opacity', { windowOpacity: 50 }, { windowOpacity: 55 }],
    ['Window color', { windowColor: '#FFFF00' }, { windowColor: '#FF00FF' }],
  ])('moves %s one on, and nothing else', (name, from, to) => {
    const changed = panel({ ...VISIBLE, ...from });

    click(`Increase ${name}`);

    expect(changed.mock.calls).toEqual([[to]]);
  });

  it.each<[string, Partial<SubtitleAppearance>, Partial<SubtitleAppearance>]>([
    ['Size', { size: 'md' }, { size: 'sm' }],
    ['Color', { color: '#00FFFF' }, { color: '#FF00FF' }],
    ['Edge', { edge: 'shadow' }, { edge: 'uniform' }],
    ['Font', { font: 'monoSerif' }, { font: 'default' }],
    ['Opacity', { opacity: 100 }, { opacity: 90 }],
    ['Background opacity', { bgOpacity: 50 }, { bgOpacity: 45 }],
    ['Background color', { bgColor: '#FF0000' }, { bgColor: '#000000' }],
    ['Window opacity', { windowOpacity: 50 }, { windowOpacity: 45 }],
    ['Window color', { windowColor: '#FFFF00' }, { windowColor: '#0000FF' }],
  ])('moves %s one back, and nothing else', (name, from, to) => {
    const changed = panel({ ...VISIBLE, ...from });

    click(`Decrease ${name}`);

    expect(changed.mock.calls).toEqual([[to]]);
  });

  it.each<[string, Partial<SubtitleAppearance>]>([
    ['Decrease Size', { size: 'sm' }],
    ['Increase Size', { size: 'xl' }],
    ['Increase Font', { font: 'smallCaps' }],
    ['Decrease Opacity', { opacity: 20 }],
    ['Increase Opacity', { opacity: 100 }],
    ['Decrease Background opacity', { bgOpacity: 0 }],
    ['Increase Background opacity', { bgOpacity: 100 }],
    ['Decrease Window opacity', { windowOpacity: 0 }],
    ['Increase Window opacity', { windowOpacity: 100 }],
  ])('stops at the end: %s', (name, at) => {
    const changed = panel(at);

    click(name);

    expect(changed.mock.calls).toEqual([[at]]);
  });

  it.each([
    ['Increase Color', '#000000'],
    ['Decrease Color', '#FFFFFF'],
  ])('starts from the first choice when the one held is not on the list: %s', (name, color) => {
    const changed = panel({ color: '#123456' });

    click(name);

    expect(changed).toHaveBeenCalledWith({ color });
  });
});

describe('a pick in the subtitle appearance', () => {
  it('takes the size that is pressed', () => {
    const changed = panel();

    click('XL');

    expect(changed).toHaveBeenCalledWith({ size: 'xl' });
  });

  it.each([
    [0, 'color'],
    [1, 'bgColor'],
    [2, 'windowColor'],
  ])('gives the colour pressed in row %i to %s', (row, key) => {
    const changed = panel(VISIBLE);

    fireEvent.click(screen.getAllByLabelText('#FF0000')[row] ?? document.body);

    expect(changed.mock.calls).toEqual([[{ [key]: '#FF0000' }]]);
  });
});

describe('the subtitle appearance under a remote', () => {
  it('opens on the size and steps it on left and right', () => {
    const changed = panel();
    expect(focused()).toBe('Size');

    press('ArrowRight');
    press('ArrowLeft');

    expect(changed.mock.calls).toEqual([[{ size: 'lg' }], [{ size: 'sm' }]]);
  });

  it('walks the rows in the order they are drawn', () => {
    panel(VISIBLE);
    const walked = [focused()];

    for (let step = 0; step < 8; step += 1) {
      press('ArrowDown');
      walked.push(focused());
    }

    expect(walked).toEqual([
      'Size',
      'Color',
      'Edge',
      'Font',
      'Opacity',
      'Background opacity',
      'Background color',
      'Window opacity',
      'Window color',
    ]);
  });
});
