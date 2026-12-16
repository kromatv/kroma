// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TabInFront } from './tab-in-front.component';

function showTab(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
}

function draw() {
  return render(<TabInFront>{(inFront) => <p>{inFront ? 'in front' : 'behind'}</p>}</TabInFront>);
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('whether the tab is the one being looked at', () => {
  it('is while the tab shows', () => {
    draw();

    expect(screen.getByText('in front')).toBeTruthy();
  });

  it('is not once the tab is hidden', () => {
    draw();

    act(() => showTab('hidden'));

    expect(screen.getByText('behind')).toBeTruthy();
  });

  it('is again once the tab shows', () => {
    draw();
    act(() => showTab('hidden'));

    act(() => showTab('visible'));

    expect(screen.getByText('in front')).toBeTruthy();
  });
});
