import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  digest,
  type Lock,
  type LockEntry,
  parseLock,
  readLock,
  renderLock,
  sameLock,
  writeLock,
} from './lock.ts';

describe('digest', () => {
  it('is the same for the same templates in any order', () => {
    expect(digest({ key: 'a', forms: { a: 'x', a_one: 'y' } })).toBe(
      digest({ key: 'a', forms: { a_one: 'y', a: 'x' } }),
    );
  });

  it('moves when any template of the message moves', () => {
    expect(digest({ key: 'a', forms: { a: 'x', a_one: 'y' } })).not.toBe(
      digest({ key: 'a', forms: { a: 'x', a_one: 'z' } }),
    );
  });

  it('stays put when the message is renamed', () => {
    expect(digest({ key: 'a', forms: { a: 'x', a_one: 'y' } })).toBe(
      digest({ key: 'b', forms: { b: 'x', b_one: 'y' } }),
    );
  });
});

describe('a lock', () => {
  it('reads back what it wrote, keys in order', () => {
    const lock: Lock = new Map([
      ['nav.home', { source: 'aaaaaaaa', translation: 'bbbbbbbb' }],
      ['cart.pay', { source: 'cccccccc', translation: 'dddddddd' }],
    ]);

    const text = renderLock(lock);

    expect(sameLock(parseLock(text), lock)).toBe(true);
    expect(text.indexOf('cart.pay')).toBeLessThan(text.indexOf('nav.home'));
  });

  it('refuses a file of another version', () => {
    expect(() => parseLock('{ "version": 2, "messages": {} }')).toThrow();
  });

  it('differs from one whose translation moved', () => {
    const before: Lock = new Map([['a', { source: 'aaaaaaaa', translation: 'bbbbbbbb' }]]);
    const after: Lock = new Map([['a', { source: 'aaaaaaaa', translation: 'cccccccc' }]]);

    expect(sameLock(before, after)).toBe(false);
  });
});

const lockOf = (entries: Record<string, LockEntry>): Lock => new Map(Object.entries(entries));

describe('whether two locks say the same', () => {
  const entry = { source: 'aaaaaaaa', translation: 'bbbbbbbb' };

  it.each([
    ['one holds more', lockOf({ a: entry, b: entry })],
    ['a key differs', lockOf({ b: entry })],
    ['the source moved', lockOf({ a: { ...entry, source: 'cccccccc' } })],
    ['the translation moved', lockOf({ a: { ...entry, translation: 'cccccccc' } })],
    ['a machine wrote one of them', lockOf({ a: { ...entry, machine: true } })],
  ])('is no when %s', (_, other) => {
    expect(sameLock(lockOf({ a: entry }), other)).toBe(false);
  });

  it('is yes when nobody says a machine wrote it and one says so', () => {
    expect(sameLock(lockOf({ a: entry }), lockOf({ a: { ...entry, machine: false } }))).toBe(true);
  });
});

describe('a lock on disk', () => {
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kroma-i18n-lock-'));
    path = join(dir, 'fr.lock.json');
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const lock: Lock = new Map([
    ['nav.home', { source: 'aaaaaaaa', translation: 'bbbbbbbb', machine: true }],
    ['nav.back', { source: 'cccccccc', translation: 'dddddddd' }],
  ]);

  it('is written once, and reads back what a machine wrote as a machine’s', () => {
    expect(writeLock(path, lock)).toBe(true);
    expect(writeLock(path, lock)).toBe(false);
    expect(readLock(path)).toEqual(lock);
    expect(readFileSync(path, 'utf8')).toContain('"nav.home": "aaaaaaaa bbbbbbbb mt"');
  });

  it('is removed once it holds nothing', () => {
    writeLock(path, lock);

    expect(writeLock(path, new Map())).toBe(true);
    expect(existsSync(path)).toBe(false);
    expect(writeLock(path, new Map())).toBe(false);
  });

  it.each(['not json', '{ "version": 1, "messages": { "a": "short" } }'])(
    'is empty when it cannot be read: %s',
    (text) => {
      writeFileSync(path, text);

      expect(readLock(path)).toEqual(new Map());
    },
  );

  it('is empty when there is none', () => {
    expect(readLock(path)).toEqual(new Map());
  });
});
