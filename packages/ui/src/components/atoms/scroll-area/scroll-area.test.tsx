// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { layout, onScreen, wearsRing } from '#ui/testing';
import { ScrollArea, type ScrollAreaProps } from './scroll-area.component';

afterEach(cleanup);

const TAGS = ['v1.2.0-beta.3', 'v1.2.0-beta.2', 'v1.2.0-beta.1'];

function press(key: string, times = 1) {
  for (let at = 0; at < times; at += 1) {
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
  }
}

function Between({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <FocusColumn>
      <Focusable label="Above" autoFocus />
      {children}
      <Focusable label="Below" />
    </FocusColumn>
  );
}

function tags(props: Partial<ScrollAreaProps> = {}) {
  render(
    onScreen(
      <Between>
        <ScrollArea focusable label="Tags" h={100} {...props}>
          {TAGS.map((tag) => (
            <Text key={tag}>{tag}</Text>
          ))}
        </ScrollArea>
      </Between>,
      { remote: true },
    ),
  );
  const region = screen.getByRole('region', { name: 'Tags' });
  const scroller = region.firstElementChild;
  const content = scroller?.firstElementChild;
  if (!scroller || !content) {
    throw new Error('the area holds no scroller');
  }
  layout(scroller, { width: 100, height: 100 });
  layout(content, { width: 400, height: 400 });
  const scroll = vi.fn();
  Object.assign(scroller, { scroll });
  return { region, scroll };
}

describe('an area of plain text', () => {
  it('is one focus stop, named to assistive tech', () => {
    const { region } = tags();

    press('ArrowDown');

    expect(wearsRing(region)).toBe(true);
  });

  it('scrolls a step on Down while it holds the focus', () => {
    const { region, scroll } = tags();
    press('ArrowDown');

    press('ArrowDown');

    expect(scroll.mock.lastCall?.[0]?.top).toBe(80);
    expect(wearsRing(region)).toBe(true);
  });

  it('hands the focus on once it shows its end', () => {
    tags();
    press('ArrowDown');

    press('ArrowDown', 5);

    expect(wearsRing(screen.getByRole('button', { name: 'Below' }))).toBe(true);
  });

  it('hands the focus back on Up from its start', () => {
    tags();
    press('ArrowDown');

    press('ArrowUp');

    expect(wearsRing(screen.getByRole('button', { name: 'Above' }))).toBe(true);
  });

  it('scrolls sideways on Right when it is horizontal', () => {
    const { scroll } = tags({ orientation: 'horizontal' });
    press('ArrowDown');

    press('ArrowRight');

    expect(scroll.mock.lastCall?.[0]?.left).toBe(80);
  });
});

describe('an area of controls', () => {
  it('takes no stop of its own and leaves the focus to them', () => {
    render(
      onScreen(
        <Between>
          <ScrollArea label="Servers" h={100}>
            <Focusable label="Living room" />
          </ScrollArea>
        </Between>,
        { remote: true },
      ),
    );

    press('ArrowDown');

    expect(screen.queryByRole('region')).toBeNull();
    expect(wearsRing(screen.getByRole('button', { name: 'Living room' }))).toBe(true);
  });
});
