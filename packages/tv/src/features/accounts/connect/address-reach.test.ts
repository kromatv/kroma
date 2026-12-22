import { describe, expect, it } from 'vitest';
import { addressReach } from './address-reach';

const encrypted = { address: 'nas', origin: { url: 'https://nas', secure: true } };
const plain = { address: 'nas', origin: { url: 'http://nas', secure: false } };

describe('addressReach', () => {
  it('is unknown until something was asked', () => {
    expect(addressReach({ probing: false, answer: null })).toBe('unknown');
  });

  it('is checking while the address is asked, whatever it said before', () => {
    expect(addressReach({ probing: true, answer: encrypted })).toBe('checking');
  });

  it('is unreachable when nothing answered', () => {
    expect(addressReach({ probing: false, answer: { address: 'nas', origin: null } })).toBe(
      'unreachable',
    );
  });

  it('says whether the server that answered encrypts', () => {
    expect(addressReach({ probing: false, answer: encrypted })).toBe('secure');
    expect(addressReach({ probing: false, answer: plain })).toBe('insecure');
  });
});
