// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { motion } from '#ui/core/tokens';
import { declared, layout, onScreen } from '#ui/testing';
import { ExpandableText } from './expandable-text.component';

const SYNOPSIS = 'A blade runner must pursue four replicants.';
const FEW = 60;
const WHOLE = 200;

const shown = () => screen.getAllByText(SYNOPSIS)[0] ?? document.body;
const ghost = () => screen.getAllByText(SYNOPSIS)[1] ?? document.body;

const lines = () => declared(shown(), '-webkit-line-clamp');
const more = () => screen.queryByText('More');
const offered = () => declared(screen.getByText('More'), 'color');
const box = () => shown().parentElement?.style.height;

function open({ few, whole, animate }: { few: number; whole: number; animate?: boolean }) {
  render(
    onScreen(
      <ExpandableText lines={2} moreLabel="More" animate={animate}>
        {SYNOPSIS}
      </ExpandableText>,
    ),
  );
  layout(shown(), { height: few });
  layout(ghost(), { height: whole });
}

const LONG = { few: FEW, whole: WHOLE };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a paragraph that fits its lines', () => {
  it('offers nothing to press', () => {
    open({ few: FEW, whole: FEW + 1 });

    expect(more()).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(box()).toBe('');
  });

  it('stays as it is when it is pressed', () => {
    open({ few: FEW, whole: FEW });

    fireEvent.click(shown());

    expect(lines()).toBe('2');
  });
});

describe('a paragraph that is not measured yet', () => {
  it('holds no height, whichever of its two copies is measured first', () => {
    render(onScreen(<ExpandableText moreLabel="More">{SYNOPSIS}</ExpandableText>));

    layout(ghost(), { height: WHOLE });

    expect(box()).toBe('');
  });
});

describe('a paragraph longer than its lines', () => {
  it('is held to them and offers the rest', () => {
    open(LONG);

    expect(lines()).toBe('2');
    expect(more()).toBeTruthy();
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false');
    expect(box()).toBe(`${FEW}px`);
  });

  it('shows everything once it is pressed', () => {
    open(LONG);

    fireEvent.click(screen.getByRole('button'));

    expect(lines()).toBeNull();
    expect(more()).toBeNull();
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps its text whole until it has finished closing', () => {
    open(LONG);
    fireEvent.click(screen.getByRole('button'));

    fireEvent.click(screen.getByRole('button'));

    expect(more()).toBeTruthy();
    expect(lines()).toBeNull();
    act(() => {
      vi.advanceTimersByTime(motion.duration.base);
    });
    expect(lines()).toBe('2');
  });

  it('closes at once, with no height to hold, when it does not animate', () => {
    open({ ...LONG, animate: false });
    fireEvent.click(screen.getByRole('button'));
    expect(lines()).toBeNull();

    fireEvent.click(screen.getByRole('button'));

    expect(lines()).toBe('2');
    expect(box()).toBe('');
  });

  it('does not take the height of the whole text for the few lines', () => {
    open(LONG);
    fireEvent.click(screen.getByRole('button'));
    layout(shown(), { height: WHOLE });

    fireEvent.click(screen.getByRole('button'));

    expect(more()).toBeTruthy();
  });

  it('lights the offer under the cursor', () => {
    open(LONG);
    const resting = offered();

    fireEvent.pointerEnter(screen.getByRole('button'));
    const lit = offered();
    fireEvent.pointerLeave(screen.getByRole('button'));

    expect(lit).not.toBe(resting);
    expect(offered()).toBe(resting);
  });
});
