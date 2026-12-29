import { describe, it } from 'vitest';
import { checkEndpoint, type Endpoint } from '../../endpoints.fixture';

describe('the feature flag endpoints', () => {
  it.each<Endpoint>([
    { name: 'list', call: (c) => c.flags.list(), method: 'GET', path: '/admin/flags' },
    {
      name: 'choose',
      call: (c) => c.flags.choose('watchTogether', { to: 'admins' }),
      method: 'PUT',
      path: '/admin/flags/watchTogether',
      body: { to: 'admins' },
    },
  ])('$name', checkEndpoint);
});
