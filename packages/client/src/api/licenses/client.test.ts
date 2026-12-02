import { describe, expect, it } from 'vitest';
import { checkEndpoint, type Endpoint } from '../../endpoints.fixture';
import { recordRequest } from '../../kroma-client.fixture';

describe('the licenses endpoint', () => {
  it.each<Endpoint>([
    { name: 'list', call: (c) => c.licenses.list(), method: 'GET', path: '/licenses' },
  ])('$name', checkEndpoint);

  it('asks the server again rather than reading a copy the browser kept', async () => {
    const modes: (RequestCache | undefined)[] = [];

    await recordRequest(
      (c) => c.licenses.list(),
      (_url, init) => {
        modes.push(init?.cache);
        return {};
      },
    );

    expect(modes).toEqual(['no-cache']);
  });
});
