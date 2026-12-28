import { describe, expect, it, vi } from 'vitest';
import { Catalogue } from './catalogue';

vi.mock('cloudflare:workers', () => ({ WorkerEntrypoint: Object }));

function catalogue() {
  const net = vi.fn(async () => new Response('the modules'));
  vi.stubGlobal('fetch', net);
  return { net, reader: new Catalogue() };
}

describe('Catalogue', () => {
  it('reads the list of modules, and sends nothing but its address', async () => {
    const { net, reader } = catalogue();
    const headers = { cookie: 'a visitor' };

    const answer = await reader.fetch(
      new Request('https://modules.kroma.tv/index.json?said=secret', { headers }),
    );

    expect(await answer.text()).toBe('the modules');
    expect(net).toHaveBeenCalledExactlyOnceWith('https://modules.kroma.tv/index.json');
  });

  it.each([
    new Request('https://elsewhere.example/index.json'),
    new Request('https://modules.kroma.tv/index.json', { method: 'POST', body: 'words' }),
  ])('refuses any other request', async (request) => {
    const { net, reader } = catalogue();

    expect((await reader.fetch(request)).status).toBe(403);
    expect(net).not.toHaveBeenCalled();
  });
});
