// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readMode, subscribeMode, THEME_BOOTSTRAP, THEME_MODES, writeMode } from './theme.ts';

beforeEach(() => {
  // oxlint-disable-next-line unicorn/no-document-cookie -- same reason as theme.ts, and this is the API under test
  document.cookie = 'kroma-theme=;path=/;max-age=0';
  delete document.documentElement.dataset.theme;
});

describe('readMode', () => {
  it('answers system for a visitor who never chose', () => {
    expect(readMode()).toBe('system');
  });

  it('reads a stored choice back', () => {
    for (const mode of THEME_MODES) {
      writeMode(mode);
      expect(readMode()).toBe(mode);
    }
  });

  it('falls back to system rather than trusting a cookie it did not write', () => {
    // oxlint-disable-next-line unicorn/no-document-cookie -- same reason as theme.ts, and this is the API under test
    document.cookie = 'kroma-theme=sepia;path=/';

    expect(readMode()).toBe('system');
  });
});

describe('writeMode', () => {
  it('stamps the document so the choice applies before any paint', () => {
    writeMode('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    writeMode('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('stores system as the ABSENCE of the attribute, which leaves the OS in charge', () => {
    writeMode('dark');
    writeMode('system');

    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readMode()).toBe('system');
  });
});

describe('subscribeMode', () => {
  it('tells of every choice until it is stopped', () => {
    const listener = vi.fn();
    const stop = subscribeMode(listener);
    writeMode('dark');

    stop();
    writeMode('light');

    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('THEME_BOOTSTRAP', () => {
  it('stamps the stored ground when it runs before the first paint', () => {
    // oxlint-disable-next-line unicorn/no-document-cookie -- same reason as theme.ts, and this is the API under test
    document.cookie = 'kroma-theme=light;path=/';

    new Function(THEME_BOOTSTRAP)();

    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('leaves the document alone for a visitor who chose system', () => {
    new Function(THEME_BOOTSTRAP)();

    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
