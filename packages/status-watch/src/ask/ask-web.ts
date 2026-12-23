import type { z } from 'zod';
import type { Why } from '../feed';

const MOST_BYTES = 1024 * 1024;
const HEADERS = { 'user-agent': 'KROMA-status', 'cache-control': 'no-cache' };

async function textOf({ body }: Response): Promise<string> {
  if (!body) {
    return '';
  }
  const decoder = new TextDecoder();
  let text = '';
  for await (const part of body) {
    text += decoder.decode(part, { stream: true });
    if (text.length > MOST_BYTES) {
      return '';
    }
  }
  return text;
}

async function ask(
  url: string,
  { signal, right }: { signal: AbortSignal; right: (text: string) => boolean },
): Promise<Why | null> {
  try {
    const response = await fetch(url, { headers: HEADERS, keepalive: false, signal });
    const text = await textOf(response);
    if (!response.ok) {
      return 'error';
    }
    return right(text) ? null : 'wrong';
  } catch {
    return 'silent';
  }
}

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** Opens a page as a visitor does, and looks for the name of KROMA in it. */
export function askPage(url: string, signal: AbortSignal): Promise<Why | null> {
  return ask(url, { signal, right: (text) => text.includes('KROMA') });
}

/** Reads a document and holds it to the shape a KROMA client needs. */
export function askJson(
  url: string,
  { expect, signal }: { expect: z.ZodType; signal: AbortSignal },
): Promise<Why | null> {
  return ask(url, { signal, right: (text) => expect.safeParse(parsed(text)).success });
}
