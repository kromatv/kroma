import { describe, expect, it } from 'vitest';
import { networkOf } from './network';

describe('the caller network', () => {
  it('is an IPv4 address itself', () => {
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
  });

  it('is the /64 of an IPv6 address, however it is written', () => {
    const network = networkOf('2001:db8:1:2:aaaa:bbbb:cccc:dddd');

    expect(networkOf('2001:0DB8:0001:0002::1')).toBe(network);
    expect(networkOf('2001:db8:1:2::')).toBe(network);
    expect(networkOf('2001:db8:1:3::1')).not.toBe(network);
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::/64');
  });
});
