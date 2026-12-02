import { describe, expect, it } from 'vitest';
import { coreSlotKind, panelSlotsOf, Ui, uiProblems } from './ui.ts';
import { Manifest } from './v3.ts';

const base = { schemaVersion: 3, id: 'tv.kroma.x', name: 'X', version: '1.0.0' };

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
});

describe('coreSlotKind', () => {
  it('names what a core slot takes, and nothing for a name the core does not open', () => {
    expect(coreSlotKind('requests.detail')).toBe('panel');
    expect(coreSlotKind('title.actions')).toBeNull();
    expect(coreSlotKind('toString')).toBeNull();
  });
});

describe('panelSlotsOf', () => {
  it('lists the slots that take a component, in the order ui lists them', () => {
    const ui = {
      'requests.detail': [{ id: 'search' }],
      'title.unknown': [{ id: 'other' }],
      'library.upgrades': [{ id: 'cutoff' }],
    };

    expect(panelSlotsOf(ui)).toEqual(['requests.detail', 'library.upgrades']);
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
});
