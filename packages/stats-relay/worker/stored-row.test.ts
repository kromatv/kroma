import { describe, expect, it } from 'vitest';
import { boundValues, type StoredRow, toRow } from './stored-row';
import { ping } from './test-support';

const STORED: StoredRow = {
  id: 'nas',
  first_seen: 1,
  last_seen: 2,
  version: '1.4.2',
  target: 'x86_64-unknown-linux-musl',
  install: 'docker',
  country: null,
  clients_tv: 0,
  clients_mobile: 0,
  clients_desktop: 0,
  locales: null,
  modules: null,
  users: 0,
  titles: 0,
  build: 0,
  flagged: 0,
};

describe('a stored row', () => {
  it('reads a zero as the number it is, and only a null as nothing reported', () => {
    expect(toRow(STORED)).toMatchObject({
      clients: { tv: 0, mobile: 0, desktop: 0 },
      users: 0,
      titles: 0,
      build: 0,
      flagged: false,
    });
    expect(toRow({ ...STORED, users: null, titles: null, build: null })).toMatchObject({
      users: undefined,
      titles: undefined,
      build: undefined,
    });
  });

  it('keeps a build nobody numbered as zero, not as nothing', () => {
    const { build: _build, ...unnumbered } = ping();

    expect(boundValues(unnumbered, null, 1).at(-1)).toBe(0);
  });
});
