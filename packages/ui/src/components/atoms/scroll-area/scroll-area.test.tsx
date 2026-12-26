import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Focusable, type FocusHandle } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { KitProvider } from '#ui/configure';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { layout, onScreen, wearsRing } from '#ui/testing';
import { ScrollArea, type ScrollAreaProps } from './scroll-area.component';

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

function measure(content: number, viewport = 100) {
  const region = screen.getByRole('region', { name: 'Tags' });
  const scroller = region.firstElementChild;
  const inner = scroller?.firstElementChild;
  if (!scroller || !inner) {
    throw new Error('the area holds no scroller');
  }
  layout(scroller, { width: viewport, height: viewport });
  layout(inner, { width: content, height: content });
  return scroller;
}

function markOf(region: HTMLElement) {
  const mark = region.lastElementChild?.firstElementChild;
  if (!mark) {
    throw new Error('the area draws no bar');
  }
  return getComputedStyle(mark);
}

function Tags(props: Readonly<Partial<ScrollAreaProps>>) {
  return (
    <ScrollArea focusable label="Tags" h={100} {...props}>
      {TAGS.map((tag) => (
        <Text key={tag}>{tag}</Text>
      ))}
    </ScrollArea>
  );
}

function show(props: Partial<ScrollAreaProps> = {}) {
  render(
    onScreen(
      <Between>
        <Tags {...props} />
      </Between>,
      { remote: true },
    ),
  );
}

function tags(props: Partial<ScrollAreaProps> = {}) {
  show(props);
  measure(400);
  const scroll = vi.fn();
  Object.assign(measure(400), { scroll });
  return { region: screen.getByRole('region', { name: 'Tags' }), scroll };
}

describe('an area of plain text', () => {
  it('is one focus stop, named to assistive tech', () => {
    const { region } = tags();

    press('ArrowDown');

    expect(document.activeElement).toBe(region);
  });

  it('scrolls a step on Down while it holds the focus', () => {
    const { region, scroll } = tags();
    press('ArrowDown');

    press('ArrowDown');

    expect(scroll.mock.lastCall?.[0]?.top).toBe(80);
    expect(document.activeElement).toBe(region);
  });

  it.each([
    [4000, '148.8px'],
    [1000, '223.2px'],
    [90_000, '24px'],
  ])(
    'marks the share of a %i long text it shows, never too long nor too short',
    (content, height) => {
      show();

      measure(content, 800);

      expect(markOf(screen.getByRole('region', { name: 'Tags' })).height).toBe(height);
    },
  );

  it('takes the bar to the bottom with the text', () => {
    const { region } = tags();
    const scroller = measure(400);

    scroller.scrollTop = 300;
    fireEvent.scroll(scroller);

    expect(markOf(region).transform).toBe('translateY(20px)');
  });

  it('lights its bar under the remote, with no ring around the text', () => {
    const { region } = tags();
    const away = markOf(region).backgroundColor;

    press('ArrowDown');

    expect(markOf(region).backgroundColor).not.toBe(away);
    expect(wearsRing(region)).toBe(false);
  });

  it('draws no bar when it is horizontal, and wears the ring in its place', () => {
    const { region } = tags({ orientation: 'horizontal' });

    press('ArrowDown');

    expect(region.children).toHaveLength(1);
    expect(wearsRing(region)).toBe(true);
  });

  it('draws no bar where no remote drives it', () => {
    render(
      <KitProvider>
        <Tags />
      </KitProvider>,
    );

    measure(400);

    expect(screen.getByRole('region', { name: 'Tags' }).children).toHaveLength(1);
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

describe('an area whose text fits', () => {
  it('is no stop, and still named to assistive tech', () => {
    show();
    measure(100);

    press('ArrowDown');

    expect(wearsRing(screen.getByRole('button', { name: 'Below' }))).toBe(true);
    expect(screen.getByRole('region', { name: 'Tags' })).toBeTruthy();
  });

  it('becomes a stop once its text outgrows it', () => {
    show();
    measure(100);
    measure(400);

    press('ArrowDown');

    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Tags' }));
  });
});

describe('the handle of an area', () => {
  it('takes the focus to it while it is a stop', () => {
    const handle = createRef<FocusHandle>();
    const { region } = tags({ focusHandle: handle });

    act(() => handle.current?.focus());

    expect(document.activeElement).toBe(region);
  });

  it('is empty while the text fits', () => {
    const handle = createRef<FocusHandle>();
    show({ focusHandle: handle });
    measure(100);

    expect(handle.current).toBeNull();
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
