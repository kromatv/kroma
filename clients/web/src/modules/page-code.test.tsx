import { render, screen } from '@testing-library/react';
import { type ComponentType, Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fetchPageCode, lazyInModule } from './page-code';

const Downloads = () => <h1>Downloads</h1>;

const loading = () => vi.fn(async () => ({ default: Downloads }));

const show = (Page: ComponentType) =>
  render(
    <Suspense fallback={<p>loading</p>}>
      <Page />
    </Suspense>,
  );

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
