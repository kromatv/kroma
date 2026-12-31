// @vitest-environment jsdom
import { PLAYER_SUBTITLE_ID } from '@kromatv/ui';
import { describe, expect, it, vi } from 'vitest';
import { chromeLayers, coversOver } from './chrome-covers';

const WIDTH = 100;
const HEIGHT = 40;

function added(parent: Element, style: string, top = 0): HTMLElement {
  const el = document.createElement('div');
  el.style.cssText = style;
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ y: top, width: WIDTH, height: HEIGHT }),
  );
  parent.append(el);
  return el;
}

function player() {
  document.body.innerHTML = '';
  const root = added(document.body, '');
  return { root, stage: added(root, 'position: absolute') };
}

const FILLED = 'background-color: rgb(1, 2, 3)';

describe('the chrome over the picture', () => {
  it.each([
    ['a fill', FILLED],
    ['a picture', 'background-image: url(a.png)'],
    ['an edge', 'border-top: 1px solid red; border-left-width: 0'],
  ])('counts a layer that paints %s', (_, style) => {
    const { root, stage } = player();
    const layer = added(root, `position: fixed; ${style}`);

    expect(chromeLayers(root, stage)).toEqual([{ root: layer, leaves: [layer] }]);
  });

  it('counts the text of a layer, and not the air around it', () => {
    const { root, stage } = player();
    const layer = added(root, 'position: absolute');
    layer.append('  ');
    const label = added(layer, '');
    label.textContent = 'Play';

    expect(chromeLayers(root, stage)).toEqual([{ root: layer, leaves: [label] }]);
  });

  it('leaves out the stage, what it holds, and what the page only lays out', () => {
    const { root, stage } = player();
    added(stage, `position: absolute; ${FILLED}`);
    added(root, FILLED);
    added(root, 'position: absolute');

    expect(chromeLayers(root, stage)).toEqual([]);
  });

  it('reads a layer placed inside another as part of it', () => {
    const { root, stage } = player();
    const outer = added(root, `position: absolute; ${FILLED}`);
    const inner = added(outer, `position: absolute; ${FILLED}`);

    expect(chromeLayers(root, stage)).toEqual([{ root: outer, leaves: [outer, inner] }]);
  });

  it('takes the bars of a full-window container one by one', () => {
    const { root, stage } = player();
    const column = added(added(root, 'position: absolute'), 'position: absolute');
    const top = added(column, `position: absolute; ${FILLED}`, 0);
    const bottom = added(column, `position: absolute; ${FILLED}`, 400);

    const layers = chromeLayers(root, stage);

    expect(layers).toEqual([
      { root: top, leaves: [top] },
      { root: bottom, leaves: [bottom] },
    ]);
    expect(coversOver(layers)).toEqual([
      { left: 0, top: 0, right: WIDTH, bottom: 40 },
      { left: 0, top: 400, right: WIDTH, bottom: 440 },
    ]);
  });

  it('has no cover for a bar that fades with its container', () => {
    const { root, stage } = player();
    const container = added(root, 'position: absolute; opacity: 0');
    added(container, `position: absolute; ${FILLED}`);

    expect(coversOver(chromeLayers(root, stage))).toEqual([]);
  });

  it.each(['opacity: 0', 'opacity: 0.02', 'visibility: hidden', 'display: none'])(
    'has no cover for a layer with %s',
    (hidden) => {
      const { root, stage } = player();
      added(root, `position: absolute; ${FILLED}; ${hidden}`);

      expect(coversOver(chromeLayers(root, stage))).toEqual([]);
    },
  );

  it('covers a visible layer and the cue on screen', () => {
    const { root, stage } = player();
    added(root, `position: absolute; ${FILLED}; opacity: 0.5`, 10);
    const cue = added(stage, '');
    cue.id = PLAYER_SUBTITLE_ID;
    added(cue, FILLED, 200);

    expect(coversOver(chromeLayers(root, stage))).toEqual([
      { left: 0, top: 10, right: WIDTH, bottom: 50 },
      { left: 0, top: 200, right: WIDTH, bottom: 240 },
    ]);
  });

  it.each([
    ['hidden', 'opacity: 0', FILLED],
    ['empty', '', ''],
  ])('has no cover for a cue that is %s', (_, style, line) => {
    const { stage } = player();
    const cue = added(stage, style);
    cue.id = PLAYER_SUBTITLE_ID;
    added(cue, line);

    expect(coversOver([])).toEqual([]);
  });
});
