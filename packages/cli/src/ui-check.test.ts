import type { Manifest } from '@kromatv/registry';
import { describe, expect, it } from 'vitest';
import { manifestOf } from './module-files.fixture';
import { actionLabelProblems, uiCheckProblems } from './ui-check';

const notes = (fields: Partial<Manifest>): Manifest => manifestOf({ ...fields });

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

  it('names a slot of another module the lookup refuses, under the module id', () => {
    const ui = { 'tv.acme.torrents/client.settings': [{ id: 'advanced' }] };

    const problems = uiCheckProblems(notes({ ui, engines: { server: '>=0.1.40' } }), (name) => ({
      problem: `ui: "${name}": unopened`,
    }));

    expect(problems).toEqual(['tv.acme.notes: ui: "tv.acme.torrents/client.settings": unopened']);
  });
});

describe('actionLabelProblems', () => {
  const actions = {
    'title.actions': [
      { id: 'find', label: 'actions.find', call: '/find' },
      { id: 'unlabelled', call: '/other' },
    ],
    'requests.detail': [{ id: 'search' }],
  };

  it('accepts an action whose label the English catalog words', () => {
    expect(actionLabelProblems(notes({ ui: actions }), { en: { 'actions.find': 'Find' } })).toEqual(
      [],
    );
  });

  it('names the label the English catalog has no words for', () => {
    const found = actionLabelProblems(notes({ ui: actions }), {
      en: {},
      fr: { 'actions.find': 'Chercher' },
    });

    expect(found).toEqual([
      'tv.acme.notes: ui: the action "find" names "actions.find", which locales/en.json lacks',
    ]);
  });

  it('names the folder of a language where the module keeps one each', () => {
    const found = actionLabelProblems(notes({ ui: actions }), { en: {} }, 'folder');

    expect(found).toEqual([
      'tv.acme.notes: ui: the action "find" names "actions.find", which locales/en/ lacks',
    ]);
  });

  it('says a module that declares actions but ships no catalog has nothing to word them with', () => {
    expect(actionLabelProblems(notes({ ui: actions }), {})).toEqual([
      'tv.acme.notes: declares ui actions but ships no locales',
    ]);
  });

  it('says nothing about a module with panels and no action', () => {
    expect(actionLabelProblems(notes({ ui: SEARCH }), {})).toEqual([]);
  });
});
