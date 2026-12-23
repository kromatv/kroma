import { z } from 'zod';

const TIMEOUT_MS = 10_000;
const MOST_CHARS = 64 * 1024;

/** What the first page of every KROMA server holds. */
export const PAGE_MARK = '<title>KROMA</title>';

const Health = z.object({ status: z.literal('ok'), instanceId: z.string(), version: z.string() });

/** What is at a server's address. `nothing` is no answer that says either way: a server that is
 *  off, one that is starting, an error. */
export type Found = 'kroma' | 'other' | 'nothing';

interface Answered {
  status: number;
  text: string;
}

const NO_ANSWER: Answered = { status: 0, text: '' };

async function startOf(body: ReadableStream<Uint8Array>): Promise<string> {
  const decoder = new TextDecoder();
  let text = '';
  for await (const chunk of body) {
    text += decoder.decode(chunk);
    if (text.length >= MOST_CHARS) {
      break;
    }
  }
  return text;
}

async function answerAt(url: string, accept: string): Promise<Answered> {
  try {
    const { status, body } = await fetch(url, {
      headers: { accept },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status, text: body ? await startOf(body) : '' };
  } catch {
    return NO_ANSWER;
  }
}

function isHealth(text: string): boolean {
  try {
    return Health.safeParse(JSON.parse(text)).success;
  } catch {
    return false;
  }
}

function healthSays({ status, text }: Answered): Found {
  if (status === 404) {
    return 'other';
  }
  if (status !== 200) {
    return 'nothing';
  }
  return isHealth(text) ? 'kroma' : 'other';
}

const isAnotherPage = ({ status, text }: Answered) => status === 200 && !text.includes(PAGE_MARK);

/** Opens `host` as any visitor would, signed in to nothing. */
export async function look(host: string): Promise<Found> {
  const [health, page] = await Promise.all([
    answerAt(`https://${host}/api/health`, 'application/json'),
    answerAt(`https://${host}/`, 'text/html'),
  ]);
  return isAnotherPage(page) ? 'other' : healthSays(health);
}
