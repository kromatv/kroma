import { act, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useSectionsInSteps } from '#web/features/catalog/home/use-sections-in-steps.hook';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';

const COUNT = 6;
const SECTION = 400;

function Home() {
  const { frame, drawn, minHeight } = useSectionsInSteps(COUNT);
  return (
    <div ref={frame} data-testid="home" style={{ minHeight }}>
      {Array.from({ length: drawn }, (_, at) => (
        <section key={at} />
      ))}
    </div>
  );
}

const home = () => screen.getByTestId('home');
const drawn = () => home().childElementCount;

async function pass(frames: number): Promise<void> {
  if (frames > 0) {
    await act(() => vi.advanceTimersByTimeAsync(16));
    await pass(frames - 1);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(COUNT * SECTION);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function box(
    this: HTMLElement,
  ) {
    const above = [...(this.parentElement?.children ?? [])].indexOf(this);
    return new DOMRect(0, above * SECTION - scrollY, 1000, SECTION);
  });
  vi.stubGlobal('innerHeight', 900);
});

it('draws the sections on screen first, then the others', async () => {
  await showPages({ '/': Home });
  const first = drawn();

  await pass(COUNT);

  expect([first, drawn()]).toEqual([2, COUNT]);
});

it('is as tall as it was left, with what was seen of it, when it is gone back to', async () => {
  const router = await showPages({ '/': Home, ...NOWHERE });
  await pass(COUNT);
  vi.stubGlobal('scrollY', 700);
  await act(async () => router.history.push('/movies'));

  await act(async () => router.history.back());
  const back = { drawn: drawn(), minHeight: home().style.minHeight };
  await pass(COUNT);

  expect(back).toEqual({ drawn: 4, minHeight: `${COUNT * SECTION}px` });
  expect(home().style.minHeight).toBe('');
});

it('starts from the top on another visit', async () => {
  const router = await showPages({ '/': Home, ...NOWHERE });
  await pass(COUNT);
  vi.stubGlobal('scrollY', 700);
  await act(async () => router.history.push('/movies'));

  await act(async () => router.history.push('/'));

  expect([drawn(), home().style.minHeight]).toEqual([2, '']);
});
