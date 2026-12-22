import { describe, expect, it } from 'vitest';
import { clientUserAgent, withUserAgent } from './user-agent';

describe('clientUserAgent', () => {
  it('names the build, the model and the platform', () => {
    expect(clientUserAgent({ version: '0.1.3', model: 'iPhone 17 Pro', os: 'iOS 26.0' })).toBe(
      'Kroma/0.1.3 (iPhone 17 Pro; iOS 26.0)',
    );
  });

  it('strips what a User-Agent cannot carry', () => {
    expect(clientUserAgent({ version: '1.0', model: 'Télé (salon)', os: 'tvOS 26.0' })).toBe(
      'Kroma/1.0 (Tl salon; tvOS 26.0)',
    );
  });

  it('stays well-formed when a field is missing', () => {
    expect(clientUserAgent({ version: '', model: '', os: '' })).toBe('Kroma/dev (Device; unknown)');
  });
});

it('puts the User-Agent on every request, beside the headers it had', async () => {
  const sent: RequestInit[] = [];
  const send = withUserAgent(async (_input, init = {}) => {
    sent.push(init);
    return new Response();
  }, 'Kroma/1.0');

  await send('http://kroma.test/api', { method: 'POST', headers: { 'x-one': '1' } });
  await send('http://kroma.test/api');

  expect(sent[0]?.method).toBe('POST');
  expect(sent.map(({ headers }) => Object.fromEntries(new Headers(headers)))).toEqual([
    { 'user-agent': 'Kroma/1.0', 'x-one': '1' },
    { 'user-agent': 'Kroma/1.0' },
  ]);
});
