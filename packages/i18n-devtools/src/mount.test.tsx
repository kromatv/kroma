// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from './mount';
import { writeSession } from './session';

const HOST = '[data-kroma-devtool="i18n"]';

let stop = () => {};

function hosts(): number {
  return document.querySelectorAll(HOST).length;
}

afterEach(async () => {
  stop();
  await Promise.resolve();
  vi.useRealTimers();
  sessionStorage.clear();
});

describe('putting the tools on the page', () => {
  it('waits a task before taking a React root, so the shell claims the document first', () => {
    vi.useFakeTimers();

    stop = mount();

    expect(hosts()).toBe(1);
    expect(document.querySelector(HOST)?.childElementCount).toBe(0);
  });

  it('replaces the one already running rather than stacking a second', async () => {
    vi.useFakeTimers();
    const first = mount();

    stop = mount();
    await Promise.resolve();

    expect(hosts()).toBe(1);

    first();
  });

  it('takes its element back when disposed', async () => {
    vi.useFakeTimers();
    stop = mount();

    stop();
    await Promise.resolve();

    expect(hosts()).toBe(0);
  });

  it.each([
    ['where a drag left it when it was open', { open: true, x: 40, y: 60 }, '40px'],
    ['in its corner when it was closed', { open: false, x: 40, y: 60 }, 'auto'],
    ['in its corner when no drag ever moved it', { open: true, x: null, y: 60 }, 'auto'],
  ])('puts the tools back %s', (_where, session, left) => {
    vi.useFakeTimers();
    writeSession(session);

    stop = mount();

    const host = document.querySelector<HTMLElement>(HOST);
    expect(host?.style.left || 'auto').toBe(left);
  });
});
