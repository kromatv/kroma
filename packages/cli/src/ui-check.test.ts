import type { Manifest } from '@kromatv/registry';
import { describe, expect, it } from 'vitest';
import { uiCheckProblems } from './ui-check';

const notes = (fields: Partial<Manifest>): Manifest => ({
  schemaVersion: 3,
  id: 'tv.acme.notes',
  name: 'Notes',
  version: '0.1.0',
  ...fields,
});

const SEARCH = { 'requests.detail': [{ id: 'search' }] };

describe('uiCheckProblems', () => {
  it('says nothing about a module with no ui', () => {
    expect(uiCheckProblems(notes({}))).toEqual([]);
  });

  it('accepts core slots on a server floor that draws them', () => {
    expect(uiCheckProblems(notes({ ui: SEARCH, engines: { server: '>=0.1.40' } }))).toEqual([]);
  });

  it('asks for the server floor that draws the slots, whatever the floor was', () => {
    const wanted =
      'tv.acme.notes: declares ui, whose slots a server before 0.1.40 cannot draw: set engines.server to ">=0.1.40"';

    expect(uiCheckProblems(notes({ ui: SEARCH, engines: { server: '>=0.1.39' } }))).toEqual([
      wanted,
    ]);
    expect(uiCheckProblems(notes({ ui: SEARCH }))).toEqual([wanted]);
  });

  it('names what the ui gets wrong, under the module id', () => {
    const ui = { 'title.panel': [{ id: 'x' }] };

    expect(uiCheckProblems(notes({ ui, engines: { server: '>=0.1.40' } }))).toEqual([
      'tv.acme.notes: ui: "title.panel" is not a slot the core opens',
    ]);
  });
});
