// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCastSdk } from './cast-sdk.fixture';
import { CAST_SENDER_URL, canWebCast, webGoogleCast } from './web-google-cast-load';

const CHROME = { userAgentData: { brands: [{ brand: 'Chromium' }, { brand: 'Google Chrome' }] } };

function page(over: { isSecureContext?: boolean; navigator?: object } = {}) {
  return { isSecureContext: true, navigator: CHROME, document, ...over };
}

function senderScripts(): HTMLScriptElement[] {
  return [...document.head.querySelectorAll('script')].filter((s) => s.src === CAST_SENDER_URL);
}

function answer(on: object, isAvailable: unknown): void {
  const callback: unknown = Reflect.get(on, '__onGCastApiAvailable');
  if (typeof callback !== 'function') {
    throw new Error('the availability callback was set');
  }
  callback(isAvailable);
}

afterEach(() => {
  for (const script of senderScripts()) {
    script.remove();
  }
});

describe('where the Web Sender loads', () => {
  it('loads in a secure context of a Chromium browser', () => {
    expect(canWebCast(page())).toBe(true);
  });

  it('never loads outside a secure context', async () => {
    expect(await webGoogleCast(page({ isSecureContext: false }))).toBeNull();
    expect(senderScripts()).toHaveLength(0);
  });

  it('never loads in a browser that is not Chromium', async () => {
    const firefox = page({ navigator: { userAgent: 'Firefox' } });
    const safari = page({ navigator: { userAgentData: { brands: [{ brand: 'Safari' }] } } });

    expect(await webGoogleCast(firefox)).toBeNull();
    expect(await webGoogleCast(safari)).toBeNull();
    expect(senderScripts()).toHaveLength(0);
  });
});

describe('loading the Web Sender', () => {
  it('sets the availability callback before it adds the script, once', () => {
    const on = page();
    const append = vi.spyOn(document.head, 'append');
    const setFirst = vi.fn(() =>
      expect(Reflect.get(on, '__onGCastApiAvailable')).toBeTypeOf('function'),
    );
    append.mockImplementationOnce((...nodes) => {
      setFirst();
      HTMLHeadElement.prototype.append.apply(document.head, nodes);
    });

    const first = webGoogleCast(on);
    const again = webGoogleCast(on);

    expect(again).toBe(first);
    expect(setFirst).toHaveBeenCalledOnce();
    expect(senderScripts()).toHaveLength(1);
    expect(senderScripts()[0]?.async).toBe(true);
  });

  it('makes a bridge once the SDK says Cast is available', async () => {
    const on = { ...page(), ...fakeCastSdk().page };

    const loading = webGoogleCast(on);
    answer(on, true);

    expect(await loading).not.toBeNull();
  });

  it('makes none when the SDK says Cast is unavailable', async () => {
    const on = { ...page(), ...fakeCastSdk().page };

    const loading = webGoogleCast(on);
    answer(on, false);

    expect(await loading).toBeNull();
  });

  it('makes none when the SDK is not shaped as documented', async () => {
    const on = page();

    const loading = webGoogleCast(on);
    answer(on, true);

    expect(await loading).toBeNull();
  });

  it('makes none when the script does not load', async () => {
    const loading = webGoogleCast(page());

    senderScripts()[0]?.dispatchEvent(new Event('error'));

    expect(await loading).toBeNull();
  });
});
