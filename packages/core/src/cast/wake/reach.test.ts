import { describe, expect, it, vi } from 'vitest';
import { httpReach } from './reach';

const INFO = 'http://192.168.1.20:8001/api/v2/';

describe('a request to a device on the network', () => {
  it('is answered with the status and the text the device sent', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 404 }));
    vi.stubGlobal('fetch', fetch);

    await expect(httpReach.http('POST', INFO)).resolves.toEqual({ status: 404, text: '{}' });
    expect(fetch).toHaveBeenCalledWith(INFO, expect.objectContaining({ method: 'POST' }));
  });

  it('is answered with nothing by a device that does not answer', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

    await expect(httpReach.http('GET', INFO)).resolves.toBeNull();
  });
});
