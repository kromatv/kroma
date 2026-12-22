// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { dockTop, underBar } from '#web/features/catalog/browse/docked-bar';

afterEach(() => {
  document.body.replaceChildren();
});

function bar(top: string): HTMLElement {
  const el = document.createElement('div');
  el.style.top = top;
  el.getBoundingClientRect = () => DOMRect.fromRect({ height: 60 });
  document.body.append(el);
  return el;
}

describe('dockTop', () => {
  it('reads where a sticky element docks, and the window’s top when it says nothing', () => {
    expect([dockTop(bar('44px')), dockTop(bar('auto'))]).toEqual([44, 0]);
  });
});

describe('underBar', () => {
  it('starts a few pixels under the docked bar', () => {
    expect(underBar(bar('44px'))).toBe(112);
  });

  it('leaves the room a bar takes before there is one', () => {
    expect(underBar(null)).toBe(72);
  });
});
