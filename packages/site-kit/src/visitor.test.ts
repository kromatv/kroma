// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { visitorGround } from './site-ground';
import { stampedWidth, visitorWidth, widthStamp } from './site-width';

const DESKTOP = { cookie: 'kroma-theme=light', 'sec-ch-ua-mobile': '?0' };

const request = vi.hoisted(() => ({ headers: new Map<string, string>() }));

vi.mock('@tanstack/react-start/server', () => ({
  getRequestHeader: (name: string) => request.headers.get(name),
}));

const asking = (headers: Record<string, string>) => {
  request.headers = new Map(Object.entries(headers));
};

const stamped = (width?: number) => {
  for (const [name, value] of Object.entries(widthStamp(width))) {
    document.documentElement.setAttribute(name, String(value));
  }
};

afterEach(() => document.documentElement.removeAttribute('data-design-width'));

describe('what a page is first rendered for', () => {
  it('is the ground and the width the request tells', () => {
    asking(DESKTOP);

    expect(visitorGround()).toBe('light');
    expect(visitorWidth()).toBe(1280);
  });

  it('is the ground of the system for a visitor who never chose', () => {
    asking({});

    expect(visitorGround()).toBe('system');
  });

  it('reaches the browser on the document', () => {
    const before = stampedWidth();
    stamped();
    const unknown = stampedWidth();
    stamped(1280);

    expect([before, unknown, stampedWidth()]).toEqual([undefined, undefined, 1280]);
  });
});
