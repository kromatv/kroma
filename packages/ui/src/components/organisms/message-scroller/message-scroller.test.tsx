// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { layout, onScreen, wearsRing } from '#ui/testing';
import { MessageScroller, type MessageScrollerRootProps } from './message-scroller.component';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  vi.useRealTimers();
});

const LINES = [
  'Can you summarize the incident channel?',
  'The first alert was a delayed export job.',
];

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function Transcript({
  lines = LINES,
  ...root
}: Readonly<Partial<MessageScrollerRootProps> & { lines?: readonly string[] }>) {
  return (
    <MessageScroller.Root {...root}>
      {lines.map((line) => (
        <MessageScroller.Item key={line} id={line}>
          <Focusable label={line} />
        </MessageScroller.Item>
      ))}
      <MessageScroller.Jump />
    </MessageScroller.Root>
  );
}

function measure(content: number) {
  const log = screen.getByRole('log');
  const scroller = log.firstElementChild;
  const inner = scroller?.firstElementChild;
  if (!(scroller instanceof HTMLElement) || !inner) {
    throw new Error('the transcript holds no scroller');
  }
  const scroll = vi.fn();
  Object.assign(scroller, { scroll });
  layout(scroller, { width: 320, height: 400 });
  layout(inner, { width: 320, height: content });
  return { scroller, inner, scroll };
}

function scrollTo(scroller: HTMLElement, top: number) {
  act(() => {
    scroller.scrollTop = top;
    fireEvent.scroll(scroller);
  });
}

describe('the transcript', () => {
  it('is a log named in the reader language', () => {
    render(onScreen(<Transcript />));

    expect(screen.getByRole('log', { name: 'Messages' })).toBeDefined();
  });

  it('takes the name it is given', () => {
    render(onScreen(<Transcript label="Incident channel" />));

    expect(screen.getByRole('log', { name: 'Incident channel' })).toBeDefined();
  });

  it('opens on its newest row', () => {
    render(onScreen(<Transcript />));

    const { scroll } = measure(1000);

    expect(scroll.mock.lastCall?.[0]?.top).toBe(600);
  });

  it('offers no way back while the newest row shows', () => {
    render(onScreen(<Transcript />));

    measure(1000);

    expect(screen.queryByRole('button', { name: 'Jump to latest' })).toBeNull();
  });
});

describe('a reader who scrolled away', () => {
  it('is offered the way back to the newest row', () => {
    render(onScreen(<Transcript />));
    const { scroller } = measure(1000);

    scrollTo(scroller, 200);

    expect(screen.getByRole('button', { name: 'Jump to latest' })).toBeDefined();
  });

  it('is taken back to it on a press', () => {
    render(onScreen(<Transcript />));
    const { scroller, scroll } = measure(1000);
    scrollTo(scroller, 200);

    fireEvent.click(screen.getByRole('button', { name: 'Jump to latest' }));

    expect(scroll.mock.lastCall?.[0]?.top).toBe(600);
  });

  it('stays where they are while a reply streams in', () => {
    render(onScreen(<Transcript autoScroll />));
    const { scroller, inner, scroll } = measure(1000);
    scrollTo(scroller, 200);
    scroll.mockClear();

    layout(inner, { width: 320, height: 1200 });

    expect(scroll).not.toHaveBeenCalled();
  });
});

describe('a reply streaming in', () => {
  it('is followed to the end under autoScroll', () => {
    render(onScreen(<Transcript autoScroll />));
    const { scroller, inner, scroll } = measure(1000);
    scrollTo(scroller, 600);

    layout(inner, { width: 320, height: 1200 });

    expect(scroll.mock.lastCall?.[0]?.top).toBe(800);
  });

  it('arrives out of view without it', () => {
    render(onScreen(<Transcript />));
    const { scroller, inner, scroll } = measure(1000);
    scrollTo(scroller, 600);
    scroll.mockClear();

    layout(inner, { width: 320, height: 1200 });

    expect(scroll).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Jump to latest' })).toBeDefined();
  });
});

describe('older rows loading above', () => {
  it('keep the reader on the rows they were reading', () => {
    const { rerender } = render(onScreen(<Transcript />));
    const { scroller, inner, scroll } = measure(1000);
    scrollTo(scroller, 200);

    rerender(onScreen(<Transcript lines={['Was checkout affected?', ...LINES]} />));
    layout(inner, { width: 320, height: 1300 });

    expect(scroll.mock.lastCall?.[0]?.top).toBe(500);
  });
});

describe('under a remote', () => {
  it('moves the focus onto the way back and runs it on OK', () => {
    render(onScreen(<Transcript />, { remote: true }));
    const { scroller, scroll } = measure(1000);
    scrollTo(scroller, 200);
    press('ArrowDown');
    press('ArrowDown');
    press('ArrowDown');

    press('Enter');

    expect(wearsRing(screen.getByRole('button', { name: 'Jump to latest' }))).toBe(true);
    expect(scroll.mock.lastCall?.[0]?.top).toBe(600);
  });
});

describe('a part outside its Root', () => {
  it('says so rather than rendering nothing', () => {
    expect(() =>
      render(
        <MessageScroller.Item id="orphan">
          <Text>orphan</Text>
        </MessageScroller.Item>,
      ),
    ).toThrow('<MessageScroller.Item> must be used inside <MessageScroller.Root>');
  });
});
