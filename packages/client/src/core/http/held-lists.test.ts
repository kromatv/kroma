import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createHeldLists } from './held-lists';

interface Answer {
  tag?: string;
  films?: unknown;
  status?: number;
}

const Film = z.object({ id: z.string(), title: z.string().trim() });
const call = { target: '/movies', schema: Film.array(), init: { headers: { 'x-view': 'card' } } };

const film = (id: string, title = id) => ({ id, title });

function answerOf({ tag, films, status = 200 }: Answer): Response {
  return new Response(films === undefined ? null : JSON.stringify(films), {
    status,
    headers: tag ? { ETag: tag } : {},
  });
}

function reading(first?: (entry: unknown) => void) {
  const lists = createHeldLists();
  const sent: Headers[] = [];
  const read = (answer: Answer) =>
    lists.read({ ...call, first }, async (init) => {
      sent.push(new Headers(init.headers));
      return answerOf(answer);
    });
  const films = async (answer: Answer) => {
    const { data = [] } = await read(answer);
    return data;
  };
  return { read, films, sent };
}

describe('a list read again', () => {
  it('names the tag of the last answer beside the headers of the call', async () => {
    const { films, sent } = reading();
    await films({ tag: '"a"', films: [film('m1')] });

    await films({ status: 304 });

    expect(sent.map((headers) => headers.get('If-None-Match'))).toEqual([null, '"a"']);
    expect(sent.map((headers) => headers.get('x-view'))).toEqual(['card', 'card']);
  });

  it('is the array given before when the server has nothing newer', async () => {
    const { films } = reading();
    const first = await films({ tag: '"a"', films: [film('m1')] });

    const again = await films({ status: 304 });

    expect(again).toBe(first);
  });

  it('is that array too when a cache answers in full under the same tag', async () => {
    const { films } = reading();
    const first = await films({ tag: '"a"', films: [film('m1')] });

    const again = await films({ tag: '"a"', films: [film('m1')] });

    expect(again).toBe(first);
  });

  it('keeps the object of every entry that did not move', async () => {
    const { films } = reading();
    const [first, second] = await films({ tag: '"a"', films: [film('m1'), film('m2')] });

    const next = await films({ tag: '"b"', films: [film('m0'), film('m1'), film('m2', ' New ')] });
    const last = await films({ tag: '"c"', films: [film('m1'), film('m0')] });

    expect(next).toEqual([film('m0'), film('m1'), film('m2', 'New')]);
    expect(next[1]).toBe(first);
    expect(next[2]).not.toBe(second);
    expect(last[0]).toBe(first);
    expect(last[1]).toBe(next[0]);
  });

  it('asks for everything while the server gives no tag', async () => {
    const { films, sent } = reading();
    const [first] = await films({ films: [film('m1')] });

    const [again] = await films({ films: [film('m1')] });

    expect(sent[1]?.has('If-None-Match')).toBe(false);
    expect(again).toEqual(first);
    expect(again).not.toBe(first);
  });
});

describe('an answer that does not fit', () => {
  it('is refused where it is wrong in the whole list, and the last answer stays', async () => {
    const { read, films, sent } = reading();
    const first = await films({ tag: '"a"', films: [film('m1')] });

    const wrong = await read({ tag: '"b"', films: [film('m1'), { id: 'm2' }] });
    const again = await films({ status: 304 });

    expect(wrong.error?.issues[0]?.path).toEqual([1, 'title']);
    expect(sent[2]?.get('If-None-Match')).toBe('"a"');
    expect(again).toBe(first);
  });

  it('is refused when it is no list', async () => {
    const { read } = reading();

    const { success } = await read({ tag: '"a"', films: film('m1') });

    expect(success).toBe(false);
  });
});

describe('the first entry of a list', () => {
  it('is given before the entries under it are read', async () => {
    const order: string[] = [];
    const Told = z.string().transform((id) => {
      order.push(id);
      return id;
    });
    const first = (id: unknown) => order.push(`${String(id)} given`);

    await createHeldLists().read(
      { target: '/home', schema: Told.array(), init: {}, first },
      async () => answerOf({ films: ['hero', 'recent'] }),
    );

    expect(order).toEqual(['hero', 'hero given', 'recent']);
  });

  it('is given as it was read, once for a list the reader then holds', async () => {
    const first = vi.fn();
    const { films } = reading(first);

    await films({ tag: '"a"', films: [film('m1', ' Dune '), film('m2')] });
    await films({ tag: '"b"', films: [film('m3'), film('m2')] });
    await films({ status: 304 });

    expect(first).toHaveBeenCalledExactlyOnceWith(film('m1', 'Dune'));
  });

  it('is not given when there is none, or when it is wrong', async () => {
    const first = vi.fn();
    const { films } = reading(first);

    await films({ films: [] });
    await films({ films: [{ id: 7 }, film('m2')] });

    expect(first).not.toHaveBeenCalled();
  });
});

describe('a long list', () => {
  it('leaves room for a key every few milliseconds of reading', async () => {
    const order: string[] = [];
    const now = vi.spyOn(Date, 'now');
    let clock = 0;
    now.mockImplementation(() => clock);
    const Slow = z.string().transform((id) => {
      clock += 4;
      order.push(id);
      return id;
    });
    setTimeout(() => order.push('key'), 0);

    const { data } = await createHeldLists().read(
      { target: '/movies', schema: Slow.array(), init: {} },
      async () => answerOf({ films: ['m1', 'm2', 'm3'] }),
    );

    expect(data).toEqual(['m1', 'm2', 'm3']);
    expect(order).toEqual(['m1', 'm2', 'key', 'm3']);
  });

  it('is read on in an idle moment, without waiting for a timer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', (run: () => void) => queueMicrotask(run));
    const Slow = z.string().transform((id) => {
      vi.setSystemTime(Date.now() + 8);
      return id;
    });

    const { data } = await createHeldLists().read(
      { target: '/movies', schema: Slow.array(), init: {} },
      async () => answerOf({ films: ['m1', 'm2', 'm3'] }),
    );

    expect(data).toEqual(['m1', 'm2', 'm3']);
  });
});
