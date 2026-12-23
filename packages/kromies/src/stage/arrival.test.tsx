// @vitest-environment jsdom
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Kromie } from '../kromie';
import { Arrival } from './arrival.component';
import { PlaceContext } from './place.context';
import { modelsFromDisk, perform } from './theatre.fixture';

beforeEach(() => modelsFromDisk());

describe('Arrival', () => {
  it('is told with the first frame that has a Kromie in it', async () => {
    const onArrival = vi.fn();
    const theatre = await perform(
      <Suspense fallback={null}>
        <PlaceContext value={0}>
          <Kromie.Root />
        </PlaceContext>
        <Arrival onArrival={onArrival} />
      </Suspense>,
    );
    expect(onArrival).not.toHaveBeenCalled();

    await theatre.wait(0.02);

    expect(onArrival).toHaveBeenCalledOnce();
  });
});
