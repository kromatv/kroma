// @vitest-environment jsdom
import { ItemId } from '@kromatv/client/media';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useFileSize } from '#web/features/playback/stats/use-file-size.hook';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

async function sizeFrom(answer: () => Promise<{ headers: Headers }>) {
  const fetched = vi.fn(answer);
  vi.stubGlobal('fetch', fetched);
  const runtime = createWebTestRuntime({ media: { streamUrl: (id: string) => `stream://${id}` } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WebRuntimeProvider value={runtime}>{children}</WebRuntimeProvider>
  );
  const itemId = ItemId.parse('m1');
  const { result } = renderHook(() => useFileSize(itemId), { wrapper });
  await act(async () => undefined);
  return { bytes: result.current, fetched };
}

const withHeaders = (headers: Record<string, string>) => async () => ({
  headers: new Headers(headers),
});

describe('useFileSize', () => {
  it('reads the whole weight off a two-byte range', async () => {
    const { bytes, fetched } = await sizeFrom(
      withHeaders({ 'Content-Range': 'bytes 0-1/7000', 'Content-Length': '2' }),
    );

    expect(bytes).toBe(7000);
    expect(fetched).toHaveBeenCalledWith('stream://m1', { headers: { Range: 'bytes=0-1' } });
  });

  it('reads the length of a server that ignores ranges', async () => {
    expect((await sizeFrom(withHeaders({ 'Content-Length': '7000' }))).bytes).toBe(7000);
  });

  it('stays at zero while the server does not say', async () => {
    expect((await sizeFrom(withHeaders({ 'Content-Range': 'bytes 0-1/*' }))).bytes).toBe(0);
    expect((await sizeFrom(withHeaders({}))).bytes).toBe(0);
    expect((await sizeFrom(() => Promise.reject(new Error('offline')))).bytes).toBe(0);
  });
});
