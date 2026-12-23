import { REMOTE_ENTRY } from '@kromatv/module-sdk/shared';
import { describe, expect, it } from 'vitest';
import { entryReads, note, type Reads } from './shared-reads';

type Bundle = Parameters<typeof entryReads>[0];

const chunk = (moduleIds: string[], imports: string[] = []) => ({
  type: 'chunk',
  moduleIds,
  imports,
});

const bundleOf = (files: Record<string, object>): Bundle => {
  const bundle: Bundle = {};
  return Object.assign(bundle, files);
};

const readsOf = (key: string, ...names: string[]): Reads => new Map([[key, new Set(names)]]);

describe('what the remote entry reads as it loads', () => {
  it('adds up, in one order, what the entry and the chunks it imports take', () => {
    const bundle = bundleOf({
      [REMOTE_ENTRY]: chunk(['entry'], ['a.js']),
      'a.js': chunk(['a'], [REMOTE_ENTRY]),
      'page.js': chunk(['page']),
    });
    const reads = new Map([
      ['entry', readsOf('react', 'useState')],
      ['a', new Map([...readsOf('react', 'memo', 'useState'), ...readsOf('@kromatv/ui', 'Row')])],
      ['page', readsOf('react', 'lazy')],
    ]);

    const read = entryReads(bundle, reads);

    expect(JSON.stringify(read)).toBe('{"@kromatv/ui":["Row"],"react":["memo","useState"]}');
  });

  it('passes over an import the build did not write, and a file that is no script', () => {
    const bundle = bundleOf({
      [REMOTE_ENTRY]: chunk(['entry'], ['react', 'style.css']),
      'style.css': { type: 'asset' },
    });

    expect(entryReads(bundle, new Map([['entry', readsOf('react', 'memo')]]))).toEqual({
      react: ['memo'],
    });
  });

  it('reads nothing where the build wrote no entry', () => {
    expect(entryReads(bundleOf({}), new Map())).toEqual({});
  });
});

describe('noting what an import takes', () => {
  it('keeps what an earlier import of the same package took', () => {
    const reads: Reads = new Map();

    note(reads, 'react', ['memo']);
    note(reads, 'react', ['lazy', 'memo']);

    expect(reads).toEqual(readsOf('react', 'memo', 'lazy'));
  });
});
