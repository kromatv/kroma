import { describe, expect, it } from 'vitest';
import { dayOf, factsOf, headlinesOf, linksOf } from './facts';
import { listed } from './listed-module.fixture';

const SHA = 'ab'.repeat(32);

const vpn = listed('tv.kroma.vpn', {
  author: 'KROMA',
  category: 'network',
  license: 'AGPL-3.0-or-later',
  repository: 'https://github.com/kromatv/kroma',
  homepage: 'https://kroma.tv',
  engines: { server: '>=0.1.39', host: '0.2.0' },
  url: 'https://dl.test/vpn.kmod',
  size: 1_572_864,
  sha256: SHA,
});

const said = (facts: readonly { label: string; value: string }[]) =>
  Object.fromEntries(facts.map(({ label, value }) => [label, value]));

describe('headlinesOf', () => {
  it('names what settles a choice', () => {
    expect(said(headlinesOf(vpn))).toEqual({
      Category: 'Network',
      Version: '1.0.0',
      Size: '1.5 MB',
      Developer: 'KROMA',
      Requires: 'KROMA 0.1.39 or later',
    });
  });

  it('leaves out what a module does not say', () => {
    expect(said(headlinesOf(listed('notes')))).toEqual({
      Category: 'More modules',
      Version: '1.0.0',
    });
  });

  it('writes a range that is not a floor as it is', () => {
    const module = listed('notes', { engines: { server: '^0.2' } });

    expect(said(headlinesOf(module)).Requires).toBe('KROMA ^0.2');
  });
});

describe('factsOf', () => {
  it('says when the version came out, and hands over the whole digest and the id', () => {
    const facts = factsOf(vpn, '2026-03-01T09:30:00Z');

    expect(said(facts).Released).toBe('March 1, 2026');
    expect(facts.flatMap(({ copy }) => copy ?? [])).toEqual(['tv.kroma.vpn', SHA]);
  });
});

describe('dayOf', () => {
  it.each([null, undefined, 'soon'])('is nothing for %s', (date) => {
    expect(dayOf(date)).toBeNull();
  });
});

describe('linksOf', () => {
  it('leads to the source, the site, the bug reports and the licence', () => {
    expect(linksOf(vpn).map(({ url }) => url)).toEqual([
      'https://github.com/kromatv/kroma',
      'https://kroma.tv',
      'https://github.com/kromatv/kroma/issues',
      'https://spdx.org/licenses/AGPL-3.0-or-later.html',
    ]);
  });

  it('leads nowhere the catalog gives no https address for', () => {
    const module = listed('notes', { repository: 'git@github.com:a/b', homepage: 'http://a.test' });

    expect(linksOf(module)).toEqual([]);
  });
});
