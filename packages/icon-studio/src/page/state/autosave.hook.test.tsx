import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { SavedIcon } from '../../wire';
import { useAutosave } from './autosave.hook';

let written: string[] = [];
let answer: (response: Response) => void = () => undefined;

const pause = (ms = 250) => act(() => vi.advanceTimersByTimeAsync(ms));

const answered = (response = Response.json({ saved: true })) =>
  act(async () => {
    answer(response);
    await vi.advanceTimersByTimeAsync(0);
  });

const opened = (svg: string | null) =>
  renderHook(({ icon }) => useAutosave(icon), { initialProps: { icon: svg } });

beforeEach(() => {
  written = [];
  vi.useFakeTimers();
  vi.stubGlobal('fetch', (_url: string, { body }: { body: string }) => {
    written.push(SavedIcon.parse(JSON.parse(body)).svg);
    return new Promise<Response>((resolve) => {
      answer = resolve;
    });
  });
});

it('saves the last of quick changes, once it has settled', async () => {
  const { result, rerender } = opened('first');

  rerender({ icon: 'second' });
  await pause(249);
  rerender({ icon: 'third' });
  await pause(249);
  const early = [...written];
  await pause(1);
  const during = result.current;
  await answered();

  expect(early).toEqual([]);
  expect(written).toEqual(['third']);
  expect(during).toEqual({ kind: 'saving' });
  expect(result.current).toEqual({ kind: 'saved' });
});

it('writes back an icon that was undone while the next one was being saved', async () => {
  const { rerender } = opened('first');

  rerender({ icon: 'second' });
  await pause();
  rerender({ icon: 'first' });
  await pause();
  await answered();
  await answered();

  expect(written).toEqual(['second', 'first']);
});

it('sends an icon again after it could not be saved', async () => {
  const { result, rerender } = opened('first');

  rerender({ icon: 'second' });
  await pause();
  await answered(Response.json({ error: 'the disk is full' }, { status: 422 }));
  const failed = result.current;
  rerender({ icon: 'third' });
  rerender({ icon: 'second' });
  await pause();
  await answered();

  expect(failed).toEqual({ kind: 'failed', why: 'the disk is full' });
  expect(written).toEqual(['second', 'second']);
  expect(result.current).toEqual({ kind: 'saved' });
});

it.each([null, 'first'])('saves nothing until %j changes', async (icon) => {
  const { result } = opened(icon);

  await pause();

  expect(written).toEqual([]);
  expect(result.current).toEqual({ kind: 'untouched' });
});
