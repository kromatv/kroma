import { describe, expect, it } from 'vitest';
import { memoryStore } from './memory-store';

const READ = { headSha: 'h', treeSha: 't', config: '{}', configError: null, etag: 'e', at: 1 };

describe('MemoryStore projects', () => {
  it('keeps the branch it read until a project moves to another branch', async () => {
    const store = memoryStore();
    await store.upsertProject({ id: 'o/r', branch: 'main', pinned: true });
    await store.setSynced('o/r', READ);

    await store.upsertProject({ id: 'o/r', branch: 'main', pinned: false });
    const same = await store.project('o/r');
    await store.upsertProject({ id: 'o/r', branch: 'next', pinned: false });
    const moved = await store.project('o/r');

    expect(same).toMatchObject({ pinned: false, etag: 'e', branchSha: 'h' });
    expect(moved).toMatchObject({ branch: 'next', etag: null, branchSha: null, headSha: 'h' });
  });

  it('records nothing for a project it does not hold', async () => {
    const store = memoryStore();

    await store.setSynced('o/gone', READ);

    expect(await store.projects()).toEqual([]);
  });
});
