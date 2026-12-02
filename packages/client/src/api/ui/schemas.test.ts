import { describe, expect, it } from 'vitest';
import { ActionOutcome, ContributedActions } from './schemas';

const FIND = {
  module: 'tv.kroma.subtitles',
  id: 'find-subtitles',
  slot: 'title.actions',
  label: 'Find subtitles',
  icon: 'subtitles',
  when: { kind: ['movie', 'episode'] },
};

describe('the actions a viewer may run', () => {
  it('reads an action with every field, and one with only what it needs', () => {
    const bare = { module: 'tv.kroma.notes', id: 'note', slot: 'episode.actions', label: 'Note' };

    const parsed = ContributedActions.parse({ actions: [FIND, bare] });

    expect(parsed.actions).toEqual([FIND, bare]);
  });

  it('leaves out an action it cannot read and keeps the others', () => {
    const later = { ...FIND, id: 'later', when: { kind: ['season'] } };

    const parsed = ContributedActions.parse({ actions: [later, FIND] });

    expect(parsed.actions.map((action) => action.id)).toEqual(['find-subtitles']);
  });
});

describe('what running an action did', () => {
  it.each([
    { kind: 'notice', text: '3 subtitles found' },
    { kind: 'open', to: '/requests/42' },
    { kind: 'refresh' },
  ])('reads a $kind', (outcome) => {
    expect(ActionOutcome.parse(outcome)).toEqual(outcome);
  });

  it.each(['https://elsewhere.example/', '//elsewhere.example/', 'requests/42'])(
    'refuses to open %s, which is not a path of this app',
    (to) => {
      expect(ActionOutcome.safeParse({ kind: 'open', to }).success).toBe(false);
    },
  );

  it('refuses an outcome it does not know', () => {
    expect(ActionOutcome.safeParse({ kind: 'download', url: '/x' }).success).toBe(false);
  });
});
