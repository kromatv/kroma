// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Hear = (event: { type: string }) => void;

const events = vi.hoisted(() => {
  const listeners: Hear[] = [];
  return { listeners };
});

vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/module-sdk')>()),
  useServerEvents: (listener: Hear) => {
    events.listeners.push(listener);
  },
}));

import { usePipelineReloadEvents } from './pipeline-actions.hook';

beforeEach(() => {
  events.listeners.length = 0;
});

describe('the pipeline kept up to date', () => {
  it.each(['pipeline.stats', 'job.started', 'job.finished', 'item.updated', 'show.updated'])(
    'reads again on %s',
    (type) => {
      const reload = vi.fn();
      renderHook(() => usePipelineReloadEvents(reload));

      events.listeners.at(-1)?.({ type });

      expect(reload).toHaveBeenCalledOnce();
    },
  );

  it('stays as it is on any other event', () => {
    const reload = vi.fn();
    renderHook(() => usePipelineReloadEvents(reload));

    events.listeners.at(-1)?.({ type: 'download.progress' });

    expect(reload).not.toHaveBeenCalled();
  });
});
