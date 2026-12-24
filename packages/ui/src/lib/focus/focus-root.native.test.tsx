// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { Activity } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FocusRoot } from './focus-root.component';

const kept = (mode: 'visible' | 'hidden') => (
  <Activity mode={mode}>
    <FocusRoot>{null}</FocusRoot>
  </Activity>
);

const hosts = (root: HTMLElement) => root.querySelectorAll('[tabindex]').length;

describe('the screen root', () => {
  it('draws the key host that holds the platform focus', () => {
    const { container } = render(<FocusRoot>{null}</FocusRoot>);

    expect(hosts(container)).toBe(1);
  });

  it('draws none where it reuses the transport of another root', () => {
    const { container } = render(<FocusRoot bridge={false}>{null}</FocusRoot>);

    expect(hosts(container)).toBe(0);
  });

  it('takes the platform focus back when its screen is shown again', () => {
    const view = render(kept('visible'));
    const requestTVFocus = vi.fn();
    Object.assign(view.container.querySelector('[tabindex]') ?? {}, { requestTVFocus });

    view.rerender(kept('hidden'));
    expect(requestTVFocus).not.toHaveBeenCalled();
    view.rerender(kept('visible'));

    expect(requestTVFocus).toHaveBeenCalledTimes(1);
  });
});
