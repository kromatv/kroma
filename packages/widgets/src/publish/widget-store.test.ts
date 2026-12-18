import { describe, expect, it, vi } from 'vitest';
import type { NativeWidgets } from './widget-store';
import { widgetData, widgetStore } from './widget-store';

function recorder(): NativeWidgets & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    publish: async (kind, json) => {
      calls.push(`publish ${kind} ${JSON.parse(json).data.title}`);
    },
    clear: async () => {
      calls.push('clear');
    },
  };
}

describe('widgetData', () => {
  it('stamps the data with the template version and the time it was made', () => {
    const now = new Date('2026-12-18T19:00:00.000Z');

    expect(widgetData('continue', { title: 'Dune' }, now)).toEqual({
      version: 1,
      kind: 'continue',
      updatedAt: '2026-12-18T19:00:00.000Z',
      data: { title: 'Dune' },
    });
  });
});

describe('widgetStore', () => {
  it('skips a publish whose data the widget already shows', async () => {
    const native = recorder();
    const store = widgetStore(native);

    await store.publish('continue', { title: 'Dune' }, []);
    await store.publish('continue', { title: 'Dune' }, []);
    await store.publish('continue', { title: 'Heat' }, []);

    expect(native.calls).toEqual(['publish continue Dune', 'publish continue Heat']);
  });

  it('clears after a publish already under way, and publishes the same data again after', async () => {
    const native = recorder();
    const store = widgetStore(native);

    const pending = store.publish('continue', { title: 'Dune' }, []);
    const cleared = store.clear();
    await Promise.all([pending, cleared]);
    await store.publish('continue', { title: 'Dune' }, []);

    expect(native.calls).toEqual(['publish continue Dune', 'clear', 'publish continue Dune']);
  });

  it('keeps going after a native call fails', async () => {
    const native = recorder();
    const failing = vi.fn().mockRejectedValueOnce(new Error('no app group'));
    const store = widgetStore({ ...native, publish: failing });

    await expect(store.publish('continue', { title: 'Dune' }, [])).rejects.toThrow('no app group');
    await store.clear();

    expect(native.calls).toEqual(['clear']);
  });
});
