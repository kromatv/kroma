// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import { declared, layout, onScreen, windowWidth } from '#ui/testing';
import { UpNextSheet, type UpNextSheetProps } from './up-next-sheet.component';
import { DATA } from './up-next-sheet.fixtures';

const SHEET_HEIGHT = 800;
const PARKED = 'translateY(650px)';
const LIFTED = 'translateY(640px)';

function sheet(over: Partial<UpNextSheetProps> = {}) {
  const panel = createRef<PanelHandle>();
  const props: UpNextSheetProps = {
    data: DATA,
    open: false,
    revealed: true,
    onOpen: vi.fn(),
    onClose: vi.fn(),
    onPlay: vi.fn(),
    ref: panel,
    ...over,
  };
  const view = render(onScreen(<UpNextSheet {...props} />));
  const redraw = (next: Partial<UpNextSheetProps>) =>
    view.rerender(onScreen(<UpNextSheet {...props} {...next} />));
  return { ...view, props, redraw, panel };
}

function slidingBox(root: Element): HTMLElement {
  const box = root.querySelector<HTMLElement>('[style*="transition-property: transform"]');
  if (!box) {
    throw new Error('no sheet on the page');
  }
  return box;
}

const measured = (root: Element) =>
  [...root.querySelectorAll('div')].filter((node) => Reflect.get(node, '__reactLayoutHandler'));

const widthOf = (name: string) => screen.getByRole('button', { name }).style.width;

function parked(over: Partial<UpNextSheetProps> = {}) {
  const shown = sheet(over);
  const box = slidingBox(shown.container);
  layout(box, { height: SHEET_HEIGHT });
  const peek = screen.getAllByRole('button', { name: 'Up next' }).at(-1) ?? box;
  return { ...shown, box, peek };
}

beforeEach(() => {
  windowWidth(1920);
});

describe('the parked up-next sheet', () => {
  it('shows its top edge and one row of what comes next', () => {
    const { box } = parked();

    expect(box.style.transform).toBe(PARKED);
    expect(screen.getByText('The Kingsroad')).toBeTruthy();
    expect(screen.queryByText('Arrival')).toBeNull();
  });

  it('shows as much of itself as it is told', () => {
    const { box } = parked({ peek: 72 });

    expect(box.style.transform).toBe('translateY(728px)');
  });

  it('stands whole, and no higher, when it is no taller than what it shows', () => {
    const { box } = parked({ peek: SHEET_HEIGHT + 1 });

    expect(box.style.transform).toBe('translateY(0px)');
  });

  it('opens from a press on the peek', () => {
    const { peek, props } = parked();

    fireEvent.click(peek);

    expect(props.onOpen).toHaveBeenCalledTimes(1);
  });

  it('rises a little under the cursor and settles as it leaves', () => {
    const { peek, box } = parked();

    fireEvent.pointerEnter(peek, { pointerType: 'mouse' });
    const under = box.style.transform;
    fireEvent.pointerLeave(peek, { pointerType: 'mouse' });

    expect(under).toBe(LIFTED);
    expect(box.style.transform).toBe(PARKED);
  });

  it('parks flat again after it was opened from under the cursor', async () => {
    const { peek, box, redraw } = parked();
    fireEvent.pointerEnter(peek, { pointerType: 'mouse' });

    await act(async () => redraw({ open: true }));
    const risen = box.style.transform;
    await act(async () => redraw({ open: false }));

    expect(risen).toBe('translateY(0px)');
    expect(box.style.transform).toBe(PARKED);
  });

  it('leaves the keys to the chrome', () => {
    const { panel } = parked();

    expect(panel.current?.onKey('Back')).toBe(false);
  });

  it('draws nothing until it is revealed', () => {
    const { container } = sheet({ revealed: false });

    expect(container.textContent).toBe('');
  });

  it('draws nothing when there is nothing to watch next', () => {
    const { container } = sheet({ data: { nextEpisodes: [], recommendations: [] } });

    expect(container.textContent).toBe('');
  });
});

describe('the open up-next sheet', () => {
  it('names each group when there are two of them', () => {
    sheet({ open: true });

    expect(screen.getByText('Next episodes')).toBeTruthy();
    expect(screen.getByText('Recommendations')).toBeTruthy();
  });

  it('names no group when there is only one', () => {
    sheet({ open: true, data: { ...DATA, recommendations: [] } });

    expect(screen.getByText('Lord Snow')).toBeTruthy();
    expect(screen.queryByText('Next episodes')).toBeNull();
  });

  it('closes from a press on the film behind it', () => {
    const { props } = sheet({ open: true });

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('closes from a press on its title', () => {
    const { props } = sheet({ open: true });
    fireEvent.mouseMove(document.body);

    fireEvent.click(screen.getByRole('button', { name: 'Up next' }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('shares the row it measured between three cards', () => {
    const { container } = sheet({ open: true });

    for (const box of measured(slidingBox(container))) {
      layout(box, { width: 1252 });
    }

    expect(widthOf('Lord Snow')).toBe('400px');
  });

  it('writes each title beside its still on a phone, not over it', () => {
    windowWidth(390);
    sheet({ open: true });

    expect(widthOf('Lord Snow')).toBe('');
    expect(screen.getByText('S1 E3 · Episode')).toBeTruthy();
  });

  it('keeps the edges of the controls above it', () => {
    sheet({ open: true, gutter: 29 });

    expect(declared(screen.getByRole('button', { name: 'Up next' }), 'padding-left')).toBe('29px');
  });

  it('keeps the width of its cards while it is off the screen', () => {
    const { container, redraw } = sheet({ open: true });
    for (const box of measured(slidingBox(container))) {
      layout(box, { width: 1252 });
    }
    redraw({ open: false, revealed: false });

    redraw({ open: true });

    expect(widthOf('Lord Snow')).toBe('400px');
  });
});
