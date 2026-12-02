import { describe, expect, it } from 'vitest';
import { coreSlotKind, panelSlotsOf, type SlotLookup, Ui, type UiEntry, uiProblems } from './ui.ts';
import { Manifest } from './v3.ts';

const base = { schemaVersion: 3, id: 'tv.kroma.x', name: 'X', version: '1.0.0' };

const findSubtitles = {
  id: 'find-subtitles',
  label: 'actions.findSubtitles',
  icon: 'subtitles',
  when: { kind: ['movie', 'episode'] },
  requires: 'settings.manage',
  call: '/actions/find-subtitles',
} satisfies UiEntry;

const settingsOnly: SlotLookup = (name) =>
  name.endsWith('settings') ? { kind: 'panel' } : { problem: `ui: "${name}": unopened` };

const offeredWhen = (when: unknown) => ({ 'title.actions': [{ ...findSubtitles, when }] });

describe('ui', () => {
  it('keeps the slots a module fills, a core one by its bare name and a module one by its id', () => {
    const ui = {
      'requests.detail': [{ id: 'search' }],
      'tv.kroma.torrents/client.settings': [{ id: 'advanced' }],
    };

    const parsed = Manifest.parse({ ...base, ui });

    expect(parsed.ui).toEqual(ui);
  });

  it('is absent for a module that fills no slot', () => {
    expect(Manifest.parse(base).ui).toBeUndefined();
  });

  it('refuses a slot name that is neither bare nor under a module id, and an entry with no id', () => {
    expect(Ui.safeParse({ 'Requests Detail': [{ id: 'search' }] }).success).toBe(false);
    expect(Ui.safeParse({ '/detail': [{ id: 'search' }] }).success).toBe(false);
    expect(Ui.safeParse({ 'requests.detail': [{}] }).success).toBe(false);
    expect(Ui.safeParse({ 'requests.detail': [{ id: 'Search' }] }).success).toBe(false);
  });

  it('refuses a slot listed with nothing in it, and a field an entry does not have', () => {
    expect(Ui.safeParse({ 'requests.detail': [] }).success).toBe(false);
    expect(Ui.safeParse({ 'requests.detail': [{ id: 'search', order: 1 }] }).success).toBe(false);
  });

  it('keeps an action entry with every field it takes', () => {
    const ui = { 'title.actions': [findSubtitles] };

    const parsed = Manifest.parse({ ...base, ui });

    expect(parsed.ui).toEqual(ui);
  });

  it('refuses a when that names no kind, a kind no title has, or a condition it does not know', () => {
    expect(Ui.safeParse(offeredWhen({ kind: [] })).success).toBe(false);
    expect(Ui.safeParse(offeredWhen({ kind: ['season'] })).success).toBe(false);
    expect(Ui.safeParse(offeredWhen({ kind: ['movie'], library: 'films' })).success).toBe(false);
  });
});

describe('coreSlotKind', () => {
  it('names what a core slot takes, and nothing for a name the core does not open', () => {
    expect(coreSlotKind('requests.detail')).toBe('panel');
    expect(coreSlotKind('title.actions')).toBe('action');
    expect(coreSlotKind('episode.actions')).toBe('action');
    expect(coreSlotKind('title.panel')).toBeNull();
    expect(coreSlotKind('toString')).toBeNull();
  });
});

describe('panelSlotsOf', () => {
  it('lists the slots that take a component, in the order ui lists them', () => {
    const ui = {
      'requests.detail': [{ id: 'search' }],
      'title.unknown': [{ id: 'other' }],
      'title.actions': [findSubtitles],
      'library.upgrades': [{ id: 'cutoff' }],
    };

    expect(panelSlotsOf(ui)).toEqual(['requests.detail', 'library.upgrades']);
  });

  it('counts a slot a module opens among the panels', () => {
    const ui = {
      'tv.acme.torrents/client.settings': [{ id: 'advanced' }],
      'requests.detail': [{ id: 'search' }],
    };

    expect(panelSlotsOf(ui)).toEqual(['tv.acme.torrents/client.settings', 'requests.detail']);
  });

  it('is empty for a module with no ui', () => {
    expect(panelSlotsOf(undefined)).toEqual([]);
    expect(panelSlotsOf(null)).toEqual([]);
  });
});

describe('uiProblems', () => {
  it('finds nothing wrong with core slots each filled once under ids of their own', () => {
    const ui = {
      'requests.detail': [{ id: 'search' }],
      'monitoring.detail': [{ id: 'quality' }],
    };

    expect(uiProblems(ui)).toEqual([]);
  });

  it('names a slot the core does not open', () => {
    expect(uiProblems({ 'title.panel': [{ id: 'x' }] })).toEqual([
      'ui: "title.panel" is not a slot the core opens',
    ]);
  });

  it('names a panel slot filled twice', () => {
    const ui = { 'requests.detail': [{ id: 'search' }, { id: 'grab' }] };

    expect(uiProblems(ui)).toEqual([
      'ui: "requests.detail" takes one panel from a module, and lists 2',
    ]);
  });

  it('names an id used twice, across slots too', () => {
    const ui = {
      'requests.detail': [{ id: 'search' }],
      'monitoring.search': [{ id: 'search' }],
    };

    expect(uiProblems(ui)).toEqual(['ui: the id "search" is used twice']);
  });

  it('finds nothing wrong with several actions in one slot', () => {
    const ui = {
      'title.actions': [
        findSubtitles,
        { id: 'refresh', label: 'actions.refresh', call: '/refresh' },
      ],
      'episode.actions': [{ id: 'episode-subtitles', label: 'actions.find', call: '/find' }],
    };

    expect(uiProblems(ui)).toEqual([]);
  });

  it('names what an action takes written on a panel entry', () => {
    const ui = { 'requests.detail': [{ id: 'search', label: 'search.title', call: '/search' }] };

    expect(uiProblems(ui)).toEqual([
      'ui: "search" in "requests.detail" sets label, call, which only an action takes: a panel entry is its id alone',
    ]);
  });

  it('names an action with no label or no call', () => {
    const ui = { 'title.actions': [{ id: 'find-subtitles' }] };

    expect(uiProblems(ui)).toEqual([
      'ui: the action "find-subtitles" in "title.actions" has no label',
      'ui: the action "find-subtitles" in "title.actions" has no call',
    ]);
  });

  it.each([
    'actions/find',
    '//elsewhere.example/find',
    '/actions/find?all=1',
    '/actions/find#top',
    '/actions/../admin',
    '/actions/find all',
    '\\actions\\find',
  ])('names an action that calls %s, which is not a path of its own module', (call) => {
    const ui = { 'title.actions': [{ ...findSubtitles, call }] };

    expect(uiProblems(ui)).toEqual([
      `ui: the action "find-subtitles" calls "${call}", which is not a path of its own module: start it with one /, with no query, no # and no ..`,
    ]);
  });

  it('takes a slot a module opens for a panel when nothing looks it up', () => {
    const ui = { 'tv.acme.torrents/client.settings': [{ id: 'advanced' }, { id: 'more' }] };

    expect(uiProblems(ui)).toEqual([
      'ui: "tv.acme.torrents/client.settings" takes one panel from a module, and lists 2',
    ]);
  });

  it('judges a slot a module opens by the lookup, and a core slot without it', () => {
    const ui = {
      'tv.acme.torrents/client.settings': [{ id: 'advanced', call: '/advanced' }],
      'tv.acme.torrents/client.stats': [{ id: 'stats' }],
      'requests.detail': [{ id: 'search' }],
    };

    expect(uiProblems(ui, settingsOnly)).toEqual([
      'ui: "advanced" in "tv.acme.torrents/client.settings" sets call, which only an action takes: a panel entry is its id alone',
      'ui: "tv.acme.torrents/client.stats": unopened',
    ]);
  });
});
