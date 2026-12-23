// @vitest-environment jsdom
import { act, fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveKromie } from './live-kromie.component';

interface Look {
  mood: string;
  move: string;
}

const root = vi.hoisted(() => vi.fn<(look: Look) => null>(() => null));

vi.mock('@kromatv/kromies', () => ({ Kromie: { Root: root } }));

const looks = () => root.mock.calls.map(([{ mood, move }]) => `${mood} ${move}`);

function later(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  root.mockClear();
});

describe('LiveKromie', () => {
  it('is sad until someone comes, and again a moment after they leave', () => {
    const { container } = render(<LiveKromie plays="lost" picture={null} />);
    const box = container.firstElementChild ?? container;

    fireEvent.pointerEnter(box);
    fireEvent.pointerLeave(box);
    later(1799);
    const before = looks();
    later(1);

    expect(before).toEqual(['sad breathe', 'joy wave']);
    expect(looks()).toEqual(['sad breathe', 'joy wave', 'sad breathe']);
  });

  it('stays glad for someone who comes back at once', () => {
    const { container } = render(<LiveKromie plays="lost" picture={null} />);
    const box = container.firstElementChild ?? container;

    fireEvent.pointerEnter(box);
    fireEvent.pointerLeave(box);
    fireEvent.pointerEnter(box);
    later(5000);

    expect(looks()).toEqual(['sad breathe', 'joy wave']);
  });

  it('forgets who left once it is off the page', () => {
    const { container, unmount } = render(<LiveKromie plays="lost" picture={null} />);
    const box = container.firstElementChild ?? container;

    fireEvent.pointerEnter(box);
    fireEvent.pointerLeave(box);
    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
