import { render } from '@testing-library/react';
import { lazy, Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Arrival } from './arrival.component';

describe('Arrival in an app', () => {
  it('is told once what is beside it has loaded, before anything is drawn', async () => {
    const onArrival = vi.fn();
    const loading: (() => void)[] = [];
    const Model = lazy(async () => {
      await new Promise<void>((done) => loading.push(done));
      return { default: () => null };
    });
    render(
      <Suspense fallback={null}>
        <Model />
        <Arrival onArrival={onArrival} />
      </Suspense>,
    );
    const whileLoading = onArrival.mock.calls.length;

    loading.forEach((done) => done());

    await vi.waitFor(() => expect(onArrival).toHaveBeenCalledOnce());
    expect(whileLoading).toBe(0);
  });
});
