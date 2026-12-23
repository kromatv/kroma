import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { Healthy } from '../answers';
import { askJson, askPage } from './ask-web';

const URL = 'https://kroma.tv/';
const signal = new AbortController().signal;

afterEach(() => {
  vi.unstubAllGlobals();
});

function answered(body: string, status = 200) {
  const fetched = vi.fn(() => Promise.resolve(new Response(body, { status })));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

describe('opening a page', () => {
  it('is content with a page of KROMA', async () => {
    const fetched = answered('<title>KROMA</title>');

    const why = await askPage(URL, signal);

    expect(why).toBeNull();
    expect(fetched).toHaveBeenCalledWith(
      URL,
      expect.objectContaining({
        signal,
        headers: expect.objectContaining({ 'user-agent': 'KROMA-status' }),
      }),
    );
  });

  it('comes as a new visitor each time, not over a line left open', async () => {
    const fetched = answered('KROMA');

    await askPage(URL, signal);

    expect(fetched).toHaveBeenCalledWith(URL, expect.objectContaining({ keepalive: false }));
  });

  it('says that the page of somebody else is the wrong one', async () => {
    answered('<title>Parked domain</title>');

    expect(await askPage(URL, signal)).toBe('wrong');
  });

  it('says that an error page is an error, whatever it reads', async () => {
    answered('KROMA is having a moment', 503);

    expect(await askPage(URL, signal)).toBe('error');
  });

  it('says that a page which does not come is silent', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('fetch failed')));

    expect(await askPage(URL, signal)).toBe('silent');
  });

  it.each([
    [1024 * 1024, null],
    [1024 * 1024 + 1, 'wrong'],
  ])('answers a page of %i letters with %s', async (length, why) => {
    answered('KROMA'.padEnd(length, '.'));

    expect(await askPage(URL, signal)).toBe(why);
  });

  it('stops reading a page that has no end', async () => {
    const part = new TextEncoder().encode('KROMA'.repeat(40_000));
    let parts = 0;
    const endless = new ReadableStream({
      pull(controller) {
        parts += 1;
        controller.enqueue(part);
      },
    });
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(endless)));

    const why = await askPage(URL, signal);

    expect(why).toBe('wrong');
    expect(parts).toBeLessThan(10);
  });

  it('says that an answer with nothing in it is the wrong one', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 200 })));

    expect(await askPage(URL, signal)).toBe('wrong');
  });
});

describe('reading a document', () => {
  it('is content with the shape it expects', async () => {
    answered('{"ok":true}');

    expect(await askJson(URL, { expect: Healthy, signal })).toBeNull();
  });

  it('reads a letter that comes in two parts', async () => {
    const bytes = new TextEncoder().encode('{"name":"é"}');
    const parts = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 10));
        controller.enqueue(bytes.slice(10));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(parts)));

    const why = await askJson(URL, { expect: z.object({ name: z.literal('é') }), signal });

    expect(why).toBeNull();
  });

  it('says that a document of another shape is the wrong one', async () => {
    answered('{"ok":false}');

    expect(await askJson(URL, { expect: Healthy, signal })).toBe('wrong');
  });

  it('says that a page in place of a document is the wrong answer', async () => {
    answered('<html>');

    expect(await askJson(URL, { expect: Healthy, signal })).toBe('wrong');
  });
});
