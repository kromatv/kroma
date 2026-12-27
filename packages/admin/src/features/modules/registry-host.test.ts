import { describe, expect, it } from 'vitest';
import { registryName, registryPlace } from '#admin/features/modules/registry-host';

const FILE = { url: 'https://mine.test/modules/registry.json', repository: false };
const REPOSITORY = { url: 'https://github.com/acme/notes', repository: true };
const CLONE = { url: 'https://git.acme.test/team/notes.git', repository: true };

describe('the name of a registry', () => {
  it('is its host, or the path of its repository', () => {
    expect(registryName(FILE)).toBe('mine.test');
    expect(registryName(REPOSITORY)).toBe('acme/notes');
    expect(registryName(CLONE)).toBe('team/notes');
  });

  it('is the text itself while it is no address', () => {
    expect(registryName({ url: 'https:/' })).toBe('https:/');
    expect(registryName({ url: 'acme', repository: true })).toBe('acme');
  });
});

describe('the place of a registry', () => {
  it('is its host, with the path of its repository', () => {
    expect(registryPlace(FILE)).toBe('mine.test');
    expect(registryPlace(REPOSITORY)).toBe('github.com/acme/notes');
    expect(registryPlace(CLONE)).toBe('git.acme.test/team/notes');
  });
});
