// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FloatingReaction,
  ReactionFloat,
  type ReactionFloatProps,
} from './reaction-float.component';

const ANA: FloatingReaction = { id: 4, kind: 'heart', name: 'Ana', label: 'Ana reacted: Love' };

const floating = (props: Partial<ReactionFloatProps> = {}) => {
  const { container } = render(<ReactionFloat reactions={[ANA]} {...props} />);
  act(() => {
    vi.advanceTimersByTime(16);
  });
  return container.firstElementChild instanceof HTMLElement ? container.firstElementChild : null;
};

const lane = (label: string) =>
  screen.getByLabelText(label).parentElement?.parentElement?.style ?? null;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('<ReactionFloat>', () => {
  it('says and names who sent a reaction', () => {
    floating();

    expect(screen.getByLabelText('Ana reacted: Love')).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
  });

  it('draws no name under a reaction that has none', () => {
    floating({ reactions: [{ ...ANA, name: undefined }] });

    expect(screen.getByLabelText('Ana reacted: Love').textContent).toBe('');
  });

  it('keeps its box and takes no press while nothing floats', () => {
    const box = floating({ reactions: [] });

    expect(box?.childElementCount).toBe(0);
    expect(box?.getAttribute('aria-live')).toBe('polite');
    expect(box && getComputedStyle(box).pointerEvents).toBe('none');
  });

  it('climbs further the larger its faces are', () => {
    floating({ size: 112 });

    expect(lane('Ana reacted: Love')?.transform).toBe('translateX(-24px) translateY(-480px)');
  });

  it('climbs no higher than it may, on smaller faces', () => {
    const box = floating({ maxHeight: 162 });

    expect(box && getComputedStyle(box).height).toBe('162px');
    expect(lane('Ana reacted: Love')?.transform).toBe('translateX(-6px) translateY(-120px)');
  });

  it('keeps the size of its faces where it has the room', () => {
    floating({ maxHeight: 900 });

    expect(lane('Ana reacted: Love')?.transform).toBe('translateX(-12px) translateY(-240px)');
  });

  it('gives reactions sent one after the other a lane each', () => {
    const next = { ...ANA, id: 5, label: 'Ben reacted: Love' };

    floating({ reactions: [ANA, next] });

    expect(lane('Ana reacted: Love')?.transform).toContain('translateX(-12px)');
    expect(lane('Ben reacted: Love')?.transform).toContain('translateX(-14px)');
  });
});
