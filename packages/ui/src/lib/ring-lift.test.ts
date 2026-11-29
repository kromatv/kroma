// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRingLift } from './ring-lift';

const frames: FrameRequestCallback[] = [];
const sheet = document.createElement('style');
sheet.textContent = [
  '.view { position: relative; z-index: 0; }',
  '.ring { outline-style: solid; outline-width: 4px; outline-offset: 6px; }',
  '.own { z-index: 30; }',
].join('\n');

function flush() {
  for (const frame of frames.splice(0)) {
    frame(0);
  }
}

function view(parent: HTMLElement, rect: DOMRect, classes = 'view'): HTMLElement {
  const element = document.createElement('div');
  element.className = classes;
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect);
  parent.append(element);
  return element;
}

function form() {
  const surface = view(document.body, new DOMRect(0, 0, 400, 300));
  const column = view(surface, new DOMRect(20, 20, 360, 200));
  const row = view(column, new DOMRect(20, 20, 360, 40));
  const next = view(column, new DOMRect(20, 68, 360, 40));
  const shell = view(row, new DOMRect(120, 20, 260, 40), 'view ring');
  const input = document.createElement('input');
  shell.append(input);
  return { surface, column, row, next, shell, input };
}

const lifted = (element: HTMLElement) => element.style.zIndex === '1';

beforeEach(() => {
  document.head.append(sheet);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
});

afterEach(() => {
  frames.length = 0;
  sheet.remove();
  document.body.replaceChildren();
});

describe('a ring reaching out of its row', () => {
  it('lifts every view it pokes out of, up to the first that holds it whole', () => {
    const release = createRingLift().retain();
    const { surface, column, row, next, shell, input } = form();

    input.focus();
    flush();

    expect([shell, row, column].map(lifted)).toEqual([true, true, true]);
    expect([surface, next].map(lifted)).toEqual([false, false]);
    release();
  });

  it('lowers them again once the focus has gone', () => {
    const release = createRingLift().retain();
    const { column, row, shell, input } = form();
    input.focus();
    flush();

    input.blur();
    flush();

    expect([shell, row, column].map(lifted)).toEqual([false, false, false]);
    release();
  });

  it('leaves a view that states its own stacking alone', () => {
    const release = createRingLift().retain();
    const { row, input } = form();
    row.classList.add('own');

    input.focus();
    flush();

    expect(row.style.zIndex).toBe('');
    release();
  });
});

describe('a focus that draws no ring', () => {
  it('lifts nothing', () => {
    const release = createRingLift().retain();
    const { row, shell, input } = form();
    shell.classList.remove('ring');

    input.focus();
    flush();

    expect([shell, row].map(lifted)).toEqual([false, false]);
    release();
  });
});

describe('the lift', () => {
  it('keeps listening until its last holder lets go', () => {
    const lift = createRingLift();
    const first = lift.retain();
    const second = lift.retain();
    const { row, input } = form();

    first();
    input.focus();
    flush();

    expect(lifted(row)).toBe(true);
    second();
    expect(lifted(row)).toBe(false);
  });

  it('stops listening once released', () => {
    createRingLift().retain()();
    const { row, input } = form();

    input.focus();
    flush();

    expect(lifted(row)).toBe(false);
  });
});
