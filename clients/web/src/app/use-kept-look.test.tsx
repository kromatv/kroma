import { RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useKeptLook } from '#web/app/use-kept-look.hook';
import { memoryRouter } from '#web/shared/lib/navigation/memory-router.fixture';

const keepLook = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock('#web/shared/lib/look/keep-look', () => ({ keepLook }));

function Page() {
  useKeptLook();
  return null;
}

async function open() {
  const router = await memoryRouter({ '/start': Page, '/next': Page }, { at: '/start' });
  render(<RouterProvider router={router} />);
  return router;
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  keepLook.mockReset().mockResolvedValue(undefined);
});

it('keeps the look of each page once it has settled', async () => {
  const router = await open();
  await pass(1499);
  const early = keepLook.mock.calls.length;
  await pass(1);
  act(() => router.history.push('/next'));

  await pass(1500);

  expect(early).toBe(0);
  expect(keepLook).toHaveBeenCalledTimes(2);
});

it('keeps none of a page left before', async () => {
  await open();
  await pass(1000);

  cleanup();
  await pass(5000);

  expect(keepLook).not.toHaveBeenCalled();
});

it('goes on when the browser has no room for one', async () => {
  keepLook.mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
  await open();

  await pass(1500);

  expect(keepLook).toHaveBeenCalledTimes(1);
});
