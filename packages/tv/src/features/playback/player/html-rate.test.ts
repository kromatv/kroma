import { describe, expect, it, vi } from 'vitest';
import { htmlChangesRate } from './html-rate';

const DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
const LG = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/94.0 Safari/537.36';
const SAMSUNG = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 Chrome/76.0';

describe('htmlChangesRate', () => {
  it('trusts a browser with a rate', () => {
    vi.stubGlobal('navigator', { userAgent: DESKTOP });

    expect(htmlChangesRate()).toBe(true);
  });

  it('keeps an LG television at its normal rate', () => {
    vi.stubGlobal('navigator', { userAgent: LG });

    expect(htmlChangesRate()).toBe(false);
  });

  it('keeps a Samsung television at its normal rate', () => {
    vi.stubGlobal('navigator', { userAgent: SAMSUNG });

    expect(htmlChangesRate()).toBe(false);
  });

  it('treats a page with no navigator as a browser', () => {
    vi.stubGlobal('navigator', undefined);

    expect(htmlChangesRate()).toBe(true);
  });
});
