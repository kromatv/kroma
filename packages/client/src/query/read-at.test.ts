import { describe, expect, it } from 'vitest';
import { isNamespace, readAt } from './read-at';

const item = (id: unknown) => Promise.resolve({ id });
const DOMAIN = { item, passkeys: { list: () => Promise.resolve([]) }, version: '1', none: null };

describe('the read at a path of a domain', () => {
  it('is the function there, down through its sub-namespaces', async () => {
    const found = readAt(DOMAIN, ['item']);

    await expect(found('i1')).resolves.toEqual({ id: 'i1' });
    await expect(readAt(DOMAIN, ['passkeys', 'list'])()).resolves.toEqual([]);
  });

  it.each([
    [['gone']],
    [['passkeys']],
    [['version']],
    [['none', 'list']],
    [['item', 'name']],
    [[]],
  ])('refuses %j, where nothing can be called', (path) => {
    expect(() => readAt(DOMAIN, path)).toThrow(new TypeError(`${path.join('.')} is not callable`));
  });
});

describe('a namespace', () => {
  it('is an object, never null nor a function', () => {
    expect(isNamespace({})).toBe(true);
    expect([null, item, 'media'].map(isNamespace)).toEqual([false, false, false]);
  });
});
