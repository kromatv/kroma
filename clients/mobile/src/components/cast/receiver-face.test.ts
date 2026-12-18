import { describe, expect, it } from 'vitest';
import { receiverIcon, receiverOwner } from './receiver-face';

const t = (key: string) => `<${key}>`;

describe('receiverIcon', () => {
  it('wears the Cast mark for a Google Cast device', () => {
    expect(receiverIcon({ platform: 'googlecast' })).toBe('cast');
  });

  it('wears a television for a set running KROMA', () => {
    expect(receiverIcon({ platform: 'Tizen' })).toBe('device-tv');
  });
});

describe('receiverOwner', () => {
  it('names Google Cast for a device that has no account', () => {
    expect(receiverOwner({ platform: 'googlecast', username: '' }, t)).toBe('<cast.googleCast>');
  });

  it('names the account a KROMA television is signed in to', () => {
    expect(receiverOwner({ platform: 'webOS', username: 'alice' }, t)).toBe('alice');
  });
});
