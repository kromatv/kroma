import { describe, expect, it } from 'vitest';
import { isLanBase, isLanRoute, isPublicRoute } from './lan-base';

describe('isLanRoute', () => {
  it('is a plain http address in a private range', () => {
    for (const route of [
      'http://192.168.1.2:4040',
      'http://10.0.0.4:80',
      'http://172.31.255.1:4040',
      'http://10.0.0.255:1',
      'http://10.255.0.0:65535',
    ]) {
      expect(isLanRoute(route), route).toBe(true);
    }
  });

  it('is nothing public, secure, named, out of range or without a port', () => {
    for (const route of [
      'http://203.0.113.7:4040',
      'http://172.32.0.1:4040',
      'https://192.168.1.2:4443',
      'http://kroma.local:4040',
      'http://192.168.1.2',
      'http://192.168.1.256:4040',
      'http://192.168.1.2:0',
      'http://192.168.1.2:65536',
      'http://192.168.1.2:4040/api',
    ]) {
      expect(isLanRoute(route), route).toBe(false);
    }
  });
});

describe('isPublicRoute', () => {
  it('is an https address on the internet', () => {
    for (const route of ['https://81.2.69.160', 'https://1.1.1.1', 'https://223.255.255.254']) {
      expect(isPublicRoute(route), route).toBe(true);
    }
  });

  it('is nothing private, in the clear, named, out of range or with a port or a path', () => {
    for (const route of [
      'https://192.168.1.2',
      'https://10.0.0.4',
      'https://127.0.0.1',
      'https://0.0.0.0',
      'https://224.0.0.1',
      'https://81.2.69.256',
      'https://81.2.69.160:4443',
      'https://81.2.69.160/api',
      'https://kroma.example',
      'http://81.2.69.160',
    ]) {
      expect(isPublicRoute(route), route).toBe(false);
    }
  });
});

describe('isLanBase', () => {
  it('is a base already on the network or on this machine', () => {
    for (const base of [
      'http://192.168.1.2:4040',
      'http://kroma.local:4040',
      'http://localhost:3000',
      'http://127.0.0.1:4040',
      'https://10.0.0.4:4443',
    ]) {
      expect(isLanBase(base), base).toBe(true);
    }
  });

  it('is not a base on the internet', () => {
    for (const base of [
      'https://kroma.example',
      'https://203.0.113.7',
      'https://local.example.com',
      'https://notlocalhost',
      'https://10.0.0',
      'kroma.example',
      '',
    ]) {
      expect(isLanBase(base), base).toBe(false);
    }
  });
});
