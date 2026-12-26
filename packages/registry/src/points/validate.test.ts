import { describe, expect, it } from 'vitest';
import { contract, method, point, slot } from './contract.fixture.ts';
import { PointsFile } from './file.ts';
import { fileProblems } from './validate.ts';

describe('PointsFile', () => {
  it('reads a file whose types are left out as one with none', () => {
    const file = PointsFile.parse({
      definer: 'core',
      points: {
        importer: {
          version: 1,
          revision: 1,
          answers: 'every',
          methods: { forget: { answer: 'unit' } },
        },
      },
    });

    expect(file.types).toEqual({});
  });

  it('refuses a point name, a type name or a definer of the wrong form', () => {
    const base = contract();

    expect(() =>
      PointsFile.parse({ ...base, points: { Client: point(base, 'client') } }),
    ).toThrow();
    expect(() => PointsFile.parse({ ...base, types: { status: { fields: {} } } })).toThrow();
    expect(() => PointsFile.parse({ ...base, definer: 'Torrents' })).toThrow();
  });

  it('refuses a slot name that is not dotted kebab-case, and a slot that is not a panel', () => {
    const base = contract();
    const settings = slot(base, 'client.settings');

    expect(() => PointsFile.parse({ ...base, slots: { 'Client.settings': settings } })).toThrow();
    expect(() => PointsFile.parse({ ...base, slots: { 'client.': settings } })).toThrow();
    expect(() =>
      PointsFile.parse({ ...base, slots: { 'client.settings': { ...settings, kind: 'action' } } }),
    ).toThrow();
  });
});

describe('fileProblems', () => {
  it('finds nothing wrong in a well-formed contract', () => {
    expect(fileProblems(contract())).toEqual([]);
  });

  it('names an expression that does not parse and a type that does not exist', () => {
    const file = contract();
    file.types.Ref = { fields: { client_ref: 'strng', when: '[u64' } };

    expect(fileProblems(file)).toEqual([
      'Ref.client_ref: no type is named "strng"',
      'Ref.when: "[u64" is not a type expression',
    ]);
  });

  it('keeps bytes to the answer of a bytes envelope and unit to whole answers and variants', () => {
    const file = contract();
    file.types.Ref = { fields: { blob: 'bytes', nothing: 'unit' } };
    point(file, 'files').methods = {
      read: { ask: 'Ref', answer: 'string', envelope: 'bytes' },
      list: { answer: '[unit]' },
    };

    expect(fileProblems(file)).toEqual([
      'files/read answer: a bytes envelope answers "bytes"',
      'files/list answer: "unit" is only a whole answer or a union variant',
      'Ref.blob: "bytes" is only the answer of a bytes envelope',
      'Ref.nothing: "unit" is only a whole answer or a union variant',
    ]);
  });

  it('refuses a reserved type name and a type that contains itself', () => {
    const file = contract();
    file.types.Provider = { fields: {} };
    file.types.Node = { fields: { children: '[Leaf]' } };
    file.types.Leaf = { fields: { parent: 'Node?' } };

    expect(fileProblems(file)).toEqual([
      'Provider: the generated code takes this name',
      'Node: a type may not contain itself',
      'Leaf: a type may not contain itself',
    ]);
  });

  it('holds an enum and a tagged union to an other they actually have', () => {
    const file = contract();
    file.types.State = { enum: ['queued', 'queued'], other: 'gone' };
    file.types.Outcome = { union: { done: 'Ref' }, tag: 'status' };
    file.types.Target = { union: { Magnet: 'string' }, other: 'Magnet' };
    file.types.Kind = { union: { a: 'Ref', b: 'unit' }, tag: 'kind', other: 'a' };

    expect(fileProblems(file)).toEqual([
      'State: a value is listed twice',
      'State: other "gone" is not one of its values',
      'Target: only a union with a tag has an other',
      'Outcome: a union with a tag needs an other, the unit variant an unknown tag reads as',
      'Kind: other "a" is not a unit variant',
    ]);
  });

  it('holds the props of a slot to a struct of the file that reaches no union', () => {
    const file = contract();
    file.slots = {
      missing: { kind: 'panel', version: 1, revision: 1, props: 'Settings' },
      'by-state': { kind: 'panel', version: 1, revision: 1, props: 'State' },
      'with-target': { kind: 'panel', version: 1, revision: 1, props: 'Pick' },
    };
    file.types.Pick = { fields: { targets: '[Picked]' } };
    file.types.Picked = { fields: { target: 'Target?' } };

    expect(fileProblems(file)).toEqual([
      'slot missing: no type is named "Settings"',
      'slot by-state: its props "State" are not a struct',
      'slot with-target: its props reach "Target", a union, which a slot does not hand',
    ]);
  });
});

describe('the examples of a contract', () => {
  it('may leave keys out, as the wire does', () => {
    const file = contract();
    method(file, 'client', 'status').examples = [{ ask: {}, answer: null }];

    expect(fileProblems(file)).toEqual([]);
  });

  it('name a key the contract lacks and a value of the wrong type, alias included', () => {
    const file = contract();
    method(file, 'client', 'status').examples = [
      {
        ask: { client_ref: 4, extra: true },
        answer: { peers: -1, downloaded_bytes: 'x', state: 'lost', labels: { a: 1 } },
      },
    ];

    expect(fileProblems(file)).toEqual([
      'client/status example 1 ask.client_ref: 4 is not string',
      'client/status example 1 ask.extra: the contract has no such key',
      'client/status example 1 answer.peers: -1 is not u32',
      'client/status example 1 answer.downloaded_bytes: "x" is not u64',
      `client/status example 1 answer.state: "lost" is not one of State's values`,
      'client/status example 1 answer.labels.a: 1 is not string',
    ]);
  });

  it('refuse an ask for a method that takes none, and skip a bytes answer', () => {
    const file = contract();
    method(file, 'client', 'ping').examples = [{ ask: { hello: 1 } }, { ask: {} }];
    method(file, 'files', 'read').examples = [{ answer: 'raw' }];

    expect(fileProblems(file)).toEqual(['client/ping example 1: the method takes no ask']);
  });

  it('check lists, maps and both kinds of union', () => {
    const file = contract();
    file.types.Refs = {
      fields: { client_refs: '[string]', target: 'Target', outcome: 'Outcome', tags: '{bool}' },
    };
    method(file, 'client', 'statuses').examples = [
      {
        ask: {
          client_refs: 'a',
          target: { Magnet: 'm', Torrent: {} },
          outcome: { status: 'nope' },
          tags: [],
        },
      },
      { ask: { client_refs: [1], target: 'Torrent', outcome: 'done', tags: { a: 'yes' } } },
      {
        ask: { target: { Torrent: { url: 'u' } }, outcome: { status: 'done', client_ref: 'r' } },
        answer: 'oops',
      },
      { ask: { target: 'Magnet' } },
    ];

    expect(fileProblems(file)).toEqual([
      'client/statuses example 1 ask.client_refs: "a" is not a list',
      'client/statuses example 1 ask.target: {"Magnet":"m","Torrent":{}} is not one variant',
      'client/statuses example 1 ask.outcome.status: "nope" is not a variant',
      'client/statuses example 1 ask.tags: [] is not a map',
      'client/statuses example 2 ask.client_refs[0]: 1 is not string',
      'client/statuses example 2 ask.target: "Torrent" is not a unit variant',
      'client/statuses example 2 ask.outcome: "done" is not an object',
      'client/statuses example 2 ask.tags.a: "yes" is not bool',
      'client/statuses example 3 answer: "oops" is not a list',
      'client/statuses example 4 ask.target: "Magnet" is not a unit variant',
    ]);
  });
});
