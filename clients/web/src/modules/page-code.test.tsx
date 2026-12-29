import { fireEvent, render, screen } from '@testing-library/react';
import { type ComponentType, Suspense, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fetchPageCode, lazyInModule } from './page-code';

const Downloads = () => <h1>Downloads</h1>;

const Presses = () => {
  const [presses, setPresses] = useState(0);
  return <button onClick={() => setPresses(presses + 1)}>{`pressed ${presses}`}</button>;
};

const loading = () => vi.fn(async () => ({ default: Downloads }));

const within = (Page: ComponentType) => (
  <Suspense fallback={<p>loading</p>}>
    <Page />
  </Suspense>
);

const show = (Page: ComponentType) => render(within(Page));

describe('a page a module made with lazy', () => {
  it('is drawn at once when its code was fetched ahead', async () => {
    const load = loading();
    const page = lazyInModule(load);
    await fetchPageCode(page);

    show(page);

    expect(screen.getByRole('heading', { name: 'Downloads' })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('fetches its own code when nobody did', async () => {
    show(lazyInModule(loading()));

    expect(screen.getByText('loading')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Downloads' })).toBeTruthy();
  });

  it('keeps what a reader did in it when its code is fetched meanwhile', async () => {
    const page = lazyInModule(async () => ({ default: Presses }));
    const { rerender } = show(page);
    fireEvent.click(await screen.findByRole('button'));

    await fetchPageCode(page);
    rerender(within(page));

    expect(screen.getByRole('button', { name: 'pressed 1' })).toBeTruthy();
  });

  it('is left to whoever opens it when it cannot be fetched', async () => {
    const load = loading().mockRejectedValueOnce(new Error('offline'));
    const page = lazyInModule(load);

    await fetchPageCode(page);
    show(page);

    expect(await screen.findByRole('heading', { name: 'Downloads' })).toBeTruthy();
  });
});

it('has nothing to fetch for a page that came with its module', async () => {
  await expect(fetchPageCode(Downloads)).resolves.toBeUndefined();
});
