import { describe, expect, it } from 'vitest';
import { fakeIo } from './io.fixture';
import { webClient } from './web-client';

const SERVER = 'http://127.0.0.1:4040';
const page = () => new Response('<html></html>');
const refused = () => {
  throw new TypeError('fetch failed');
};

describe('webClient', () => {
  it('is the server when the server answers with a page', async () => {
    const { io } = fakeIo({ routes: { 'GET /': page } });

    expect(await webClient(SERVER, '/kroma', io)).toBe(SERVER);
  });

  it('is the Vite client of the checkout when the server serves none', async () => {
    const { io } = fakeIo();

    expect(await webClient(SERVER, '/kroma', io)).toBe('http://localhost:3000');
  });

  it('is nowhere for a server without one, outside a checkout', async () => {
    const { io } = fakeIo({ routes: { 'GET /': refused } });

    expect(await webClient(SERVER, null, io)).toBeNull();
  });
});
