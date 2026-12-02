import type { LicenseEntry, Licenses } from '@kromatv/client/licenses';
import { describe, expect, it } from 'vitest';
import {
  matchingPackages,
  noticeHeading,
  ofKind,
  packageKinds,
  packageLinks,
  type ShippedPackage,
  shippedPackages,
} from './licenses';

const entry = (name: string, more: Partial<LicenseEntry> = {}): LicenseEntry => ({
  kind: 'npm',
  name,
  version: '1.0.0',
  license: 'MIT',
  source: null,
  texts: [],
  ...more,
});

const manifest = (entries: LicenseEntry[], texts: string[] = []): Licenses => ({ texts, entries });

const shipped = (more: Partial<ShippedPackage>): ShippedPackage => ({
  key: 'pkg',
  kind: 'npm',
  name: 'pkg',
  version: '1.0.0',
  license: 'MIT',
  source: null,
  texts: [],
  surfaces: ['web'],
  ...more,
});

describe('shippedPackages', () => {
  it('lists a package two builds ship once, under both', () => {
    const builds = [
      { surface: 'server' as const, licenses: manifest([entry('serde', { kind: 'crate' })]) },
      {
        surface: 'web' as const,
        licenses: manifest([entry('react'), entry('serde', { kind: 'crate' })]),
      },
    ];

    const packages = shippedPackages(builds);

    expect(packages.map((one) => [one.name, one.surfaces])).toEqual([
      ['react', ['web']],
      ['serde', ['server', 'web']],
    ]);
  });

  it('keeps two versions of one package apart', () => {
    const builds = [
      {
        surface: 'server' as const,
        licenses: manifest([
          entry('syn', { version: '1.0.0' }),
          entry('syn', { version: '2.0.0' }),
        ]),
      },
    ];

    const packages = shippedPackages(builds);

    expect(packages.map((one) => one.key)).toEqual(['npm:syn@1.0.0', 'npm:syn@2.0.0']);
  });

  it('reads each package its own texts out of the build it came from', () => {
    const builds = [
      {
        surface: 'server' as const,
        licenses: manifest([entry('a', { texts: [1, 0] })], ['A', 'B']),
      },
      { surface: 'web' as const, licenses: manifest([entry('b', { texts: [0, 7] })], ['C']) },
    ];

    const packages = shippedPackages(builds);

    expect(packages.map((one) => one.texts)).toEqual([['B', 'A'], ['C']]);
  });

  it('links only a web address', () => {
    const builds = [
      {
        surface: 'web' as const,
        licenses: manifest([
          entry('a', { source: 'https://github.com/a/a' }),
          entry('b', { source: 'javascript:alert(1)' }),
        ]),
      },
    ];

    const packages = shippedPackages(builds);

    expect(packages.map((one) => one.source)).toEqual(['https://github.com/a/a', null]);
  });
});

describe('matchingPackages', () => {
  const packages: ShippedPackage[] = shippedPackages([
    {
      surface: 'web',
      licenses: manifest([
        entry('react', { version: '19.2.0' }),
        entry('zod', { license: 'Apache-2.0' }),
        entry('tokio', { license: null, version: null }),
      ]),
    },
  ]);

  it('finds a package by its name, its version or its license, whatever the case', () => {
    expect(matchingPackages(packages, ' REACT ').map((one) => one.name)).toEqual(['react']);
    expect(matchingPackages(packages, '19.2').map((one) => one.name)).toEqual(['react']);
    expect(matchingPackages(packages, 'apache').map((one) => one.name)).toEqual(['zod']);
  });

  it('matches every package for a blank query', () => {
    expect(matchingPackages(packages, '  ')).toBe(packages);
  });
});

describe('packageKinds', () => {
  const packages: ShippedPackage[] = shippedPackages([
    {
      surface: 'web',
      licenses: manifest([entry('react'), entry('Hanken Grotesk', { kind: 'asset' })]),
    },
    {
      surface: 'server',
      licenses: manifest([entry('serde', { kind: 'crate' }), entry('tokio', { kind: 'crate' })]),
    },
  ]);

  it('offers Rust crates first, then npm packages, then vendored files', () => {
    const kinds = packageKinds(packages, packages);

    expect(kinds).toEqual([
      { kind: 'crate', count: 2 },
      { kind: 'npm', count: 1 },
      { kind: 'asset', count: 1 },
    ]);
  });

  it('counts what a search matches and keeps a kind it matched none of', () => {
    const kinds = packageKinds(packages, matchingPackages(packages, 'serde'));

    expect(kinds).toEqual([
      { kind: 'crate', count: 1 },
      { kind: 'npm', count: 0 },
      { kind: 'asset', count: 0 },
    ]);
  });

  it('leaves out a kind no build ships', () => {
    const web = packages.filter((one) => one.kind === 'npm');

    const kinds = packageKinds(web, web);

    expect(kinds).toEqual([{ kind: 'npm', count: 1 }]);
  });
});

describe('ofKind', () => {
  const packages: ShippedPackage[] = shippedPackages([
    {
      surface: 'server',
      licenses: manifest([entry('serde', { kind: 'crate' }), entry('react')]),
    },
  ]);

  it('keeps the packages of one kind', () => {
    expect(ofKind(packages, 'crate').map((one) => one.name)).toEqual(['serde']);
  });

  it('keeps every package when no kind is chosen', () => {
    expect(ofKind(packages, null)).toBe(packages);
  });
});

describe('packageLinks', () => {
  it('links an npm package to its version on npm, then to its GitHub repository', () => {
    const pkg = shipped({
      name: '@babel/runtime',
      version: '7.29.10',
      source: 'https://github.com/babel/babel',
    });

    const links = packageLinks(pkg);

    expect(links).toEqual([
      { kind: 'npm', href: 'https://www.npmjs.com/package/@babel/runtime/v/7.29.10' },
      { kind: 'github', href: 'https://github.com/babel/babel' },
    ]);
  });

  it('links a crate to its version on crates.io and names a GitLab source', () => {
    const pkg = shipped({
      kind: 'crate',
      name: 'serde',
      version: '1.0.229',
      source: 'https://gitlab.com/a/b',
    });

    const links = packageLinks(pkg);

    expect(links).toEqual([
      { kind: 'crates', href: 'https://crates.io/crates/serde/1.0.229' },
      { kind: 'gitlab', href: 'https://gitlab.com/a/b' },
    ]);
  });

  it('links a package with no version to its registry page, and any other source as a source', () => {
    const pkg = shipped({
      name: 'lezer',
      version: null,
      source: 'https://code.haverbeke.berlin/lezer',
    });

    const links = packageLinks(pkg);

    expect(links).toEqual([
      { kind: 'npm', href: 'https://www.npmjs.com/package/lezer' },
      { kind: 'source', href: 'https://code.haverbeke.berlin/lezer' },
    ]);
  });

  it('gives a vendored file no registry page, and nothing without a source', () => {
    const pkg = shipped({ kind: 'asset', source: null });

    const links = packageLinks(pkg);

    expect(links).toEqual([]);
  });
});

describe('noticeHeading', () => {
  it('reads the heading a text opens with', () => {
    const text =
      '\n                              Apache License\n                        Version 2.0, January 2004\n';

    const heading = noticeHeading(text);

    expect(heading).toBe('Apache License');
  });

  it('gives null for a text that opens with its copyright line', () => {
    const text = 'Copyright (c) 2015 Andrew Gallant\n\nPermission is hereby granted';

    const heading = noticeHeading(text);

    expect(heading).toBeNull();
  });

  it('gives null for a first sentence too long to be a heading', () => {
    const text =
      'Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file';

    const heading = noticeHeading(text);

    expect(heading).toBeNull();
  });

  it('gives null for an empty text', () => {
    const heading = noticeHeading('  \n ');

    expect(heading).toBeNull();
  });
});
