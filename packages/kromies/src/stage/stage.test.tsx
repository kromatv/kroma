// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Kromie } from '../kromie';

const NOTHING = {
  observe: () => undefined,
  unobserve: () => undefined,
  disconnect: () => undefined,
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
  vi.stubGlobal('IntersectionObserver', function observer() {
    return NOTHING;
  });
  vi.stubGlobal('ResizeObserver', function observer(measure: () => void) {
    return { ...NOTHING, observe: measure };
  });
});

describe('Kromie.Root on a page', () => {
  it('is a picture with a name for a screen reader', () => {
    render(<Kromie.Root label="A Kromie that waves" />);

    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('A Kromie that waves');
  });

  it('is decoration without a label', () => {
    const { container } = render(<Kromie.Root />);

    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows its fallback until it is there', () => {
    render(<Kromie.Root fallback={<p>A picture of it</p>} />);

    const picture = screen.getByText('A picture of it');

    expect(picture.parentElement?.style.opacity).toBe('1');
  });

  it('gives way to its fallback where there is no WebGL', async () => {
    const rect = new DOMRect(0, 0, 400, 400);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'error').mockReturnValue(undefined);

    render(<Kromie.Root label="A Kromie" fallback={<p>A picture of it</p>} />);

    await waitFor(() => expect(screen.queryByRole('img')).toBeNull());
    expect(screen.getByText('A picture of it')).toBeTruthy();
  });
});
