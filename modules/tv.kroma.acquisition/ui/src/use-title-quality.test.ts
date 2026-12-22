// @vitest-environment jsdom
import { moduleHost } from '@kromatv/module-sdk/testing';
import { renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { rules } from './rules.fixtures';
import { useTitleQuality } from './use-title-quality.hook';

const VIEW = {
  profileId: 'default',
  profileName: 'Main',
  customProfile: false,
  cutoffUnmet: false,
  files: [],
};

it('is loading again for another title, the profiles being read already', async () => {
  const { wrapper } = moduleHost({
    'GET /acquisition/rules': rules(),
    'GET /acquisition/titles/movie/603': VIEW,
    'GET /acquisition/titles/movie/604': VIEW,
  });
  const { result, rerender } = renderHook(({ tmdbId }) => useTitleQuality('movie', tmdbId), {
    initialProps: { tmdbId: 603 },
    wrapper,
  });
  await waitFor(() => expect(result.current.loading).toBe(false));

  rerender({ tmdbId: 604 });

  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
});
