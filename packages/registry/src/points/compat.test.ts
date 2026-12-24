import { describe, expect, it } from 'vitest';
import { changesOf, compat, slotChangesOf } from './compat.ts';
import { contract, method, point, slot } from './contract.fixture.ts';

const levels = (changes: { level: string; at: string; what: string }[]) =>
  changes.map((c) => `${c.level} ${c.at}: ${c.what}`);

describe('compat', () => {
  it('finds no change between a contract and its copy', () => {
    expect(compat(contract(), contract())).toEqual([]);
  });

  it('ignores wording, examples, secrets and the names of types', () => {
    const next = contract();
    point(next, 'client').doc = 'Engines.';
    method(next, 'client', 'add').examples = [];
    next.types.Link = next.types.Ref ?? { fields: {} };
    method(next, 'files', 'read').ask = 'Link';

    expect(compat(contract(), next)).toEqual([]);
  });

  it('reads points and methods added and removed', () => {
    const next = contract();
    delete next.points.files;
    next.points.extra = { version: 1, revision: 1, answers: 'one', methods: {} };
    delete point(next, 'client').methods.ping;
    point(next, 'client').methods.pause = { ask: 'Ref', answer: 'unit' };
    point(next, 'client').methods.stats = { answer: 'json', optional: true };

    expect(levels(compat(contract(), next))).toEqual([
      'breaking files: point removed',
      'breaking client/ping: method removed',
      'breaking client/pause: required method added',
      'additive client/stats: optional method added',
      'additive extra: point added',
    ]);
  });

  it('reads a change to who answers, the envelope, optional and the ask limit', () => {
    const next = contract();
    point(next, 'client').answers = 'every';
    method(next, 'client', 'status').envelope = 'result';
    method(next, 'client', 'statuses').optional = false;
    method(next, 'client', 'ping').optional = true;
    method(next, 'client', 'add').limits = { askBytes: 16 * 1024 * 1024 };
    method(next, 'files', 'read').limits = { askBytes: 1024 };

    expect(levels(compat(contract(), next))).toEqual([
      'breaking client: answers named became every',
      'additive client/add: askBytes became 16777216',
      'breaking client/status: envelope bare became result',
      'breaking client/statuses: became required',
      'breaking client/ping: became optional',
      'breaking files/read: askBytes became 1024',
    ]);
  });

  it('reads fields added, removed, aliased, left out and retyped, once per point', () => {
    const next = contract();
    next.types.Status = {
      fields: {
        client_ref: 'string',
        state: 'State',
        peers: 'u64',
        labels: { type: '{string}', omit: 'empty' },
        lifetime_downloaded_bytes: { type: 'u64', aliases: ['bytes_down'] },
        seeds: 'u32',
      },
    };
    next.types.AddCall = { fields: { client: 'Client', label: 'string', hash: 'string?' } };

    expect(levels(compat(contract(), next))).toEqual([
      'additive client/add ask.hash: now always written',
      'breaking client/status answer.peers: u32 became u64',
      'breaking client/status answer.labels: now left out when empty',
      'breaking client/status answer.lifetime_downloaded_bytes: alias downloaded_bytes removed',
      'additive client/status answer.lifetime_downloaded_bytes: alias bytes_down added',
      'additive client/status answer.seeds: field added',
    ]);
  });

  it('reads a field that becomes optional as breaking and one that stops being as additive', () => {
    const next = contract();
    next.types.Ref = { fields: { client_ref: 'string?' } };
    method(next, 'client', 'status').answer = 'Status';
    method(next, 'client', 'add').answer = '[string]';

    const changes = levels(changesOf(compat(contract(), next), 'client'));

    expect(changes).toEqual([
      'breaking client/add answer: string became [string]',
      'breaking client/status ask.client_ref: became optional: an old reader fails on null',
      'additive client/status answer: no longer optional: an old writer may still send null, read as the default',
    ]);
  });

  it('reads enum values and union variants added and removed', () => {
    const old = contract();
    old.types.Holder = { fields: { state: 'State', target: 'Target', outcome: 'Outcome' } };
    method(old, 'files', 'read').ask = 'Holder';
    const next = structuredClone(old);
    next.types.State = { enum: ['queued', 'error', 'paused'], other: 'error' };
    next.types.Target = { union: { Magnet: 'string', Url: 'string' } };
    next.types.Outcome = {
      union: { pending: 'unit', other: 'unit', failed: 'unit' },
      tag: 'status',
      other: 'other',
    };

    expect(levels(changesOf(compat(old, next), 'files'))).toEqual([
      'breaking files/read ask.state: value done removed',
      'additive files/read ask.state: value paused added',
      'breaking files/read ask.target.Torrent: variant removed',
      'breaking files/read ask.target.Url: variant added to an externally tagged union',
      'breaking files/read ask.outcome.done: variant removed',
      'additive files/read ask.outcome.failed: variant added',
    ]);
  });

  it('reads a change of shape, tag or other as breaking', () => {
    const old = contract();
    old.types.Holder = { fields: { state: 'State', outcome: 'Outcome', target: 'Target' } };
    method(old, 'files', 'read').ask = 'Holder';
    const next = structuredClone(old);
    next.types.State = { fields: {} };
    next.types.Outcome = {
      union: {
        done: { fields: { client_ref: 'string' } },
        pending: 'unit',
        other: 'unit',
        gone: 'unit',
      },
      tag: 'kind',
      other: 'gone',
    };
    next.types.Target = { union: { Magnet: { fields: { uri: 'string' } }, Torrent: 'string' } };

    expect(levels(changesOf(compat(old, next), 'files'))).toEqual([
      'breaking files/read ask.state: a enum became a struct',
      'breaking files/read ask.outcome: tag status became kind',
      'breaking files/read ask.outcome: other other became gone',
      'additive files/read ask.outcome.gone: variant added',
      'breaking files/read ask.target.Magnet: variant changed shape',
      'breaking files/read ask.target.Torrent: variant changed shape',
    ]);
  });

  it('reads an enum whose other moved as breaking', () => {
    const next = contract();
    next.types.State = { enum: ['queued', 'done', 'error'], other: 'queued' };

    expect(levels(changesOf(compat(contract(), next), 'client'))[0]).toBe(
      'breaking client/status answer.state: other error became queued',
    );
  });

  it('reads an ask given to a method that had none as fields added, and the reverse as removed', () => {
    const next = contract();
    method(next, 'client', 'ping').ask = 'Ref';
    method(next, 'client', 'statuses').ask = undefined;
    method(next, 'files', 'read').ask = 'string';

    expect(levels(compat(contract(), next))).toEqual([
      'breaking client/statuses ask.client_refs: field removed',
      'additive client/ping ask.client_ref: field added',
      'breaking files/read ask: Ref became string',
    ]);
  });

  it('reads an ask that is not a struct appearing as a change of shape', () => {
    const next = contract();
    method(next, 'client', 'ping').ask = '[string]';

    expect(levels(compat(contract(), next))).toEqual([
      'breaking client/ping ask: the ask changed shape',
    ]);
  });

  it('reads a slot added as additive and one removed as breaking', () => {
    const next = contract();
    next.slots = { 'client.status': { ...slot(next, 'client.settings'), props: 'Status' } };

    expect(levels(compat(contract(), next))).toEqual([
      'breaking slot client.settings: removed',
      'additive slot client.status: added',
    ]);
  });

  it('reads the props of a slot as fields, apart from the changes of every point', () => {
    const next = contract();
    slot(next, 'client.settings').props = 'Settings';
    next.types.Settings = {
      fields: {
        clientId: 'u64',
        readOnly: 'bool',
        state: 'State?',
        labels: '{[u32]}',
        note: 'string?',
      },
    };
    method(next, 'client', 'ping').optional = true;

    const changes = compat(contract(), next);

    expect(levels(slotChangesOf(changes, 'client.settings'))).toEqual([
      'breaking slot client.settings props.clientId: string became u64',
      'additive slot client.settings props.note: field added',
    ]);
    expect(levels(changesOf(changes, 'client'))).toEqual(['breaking client/ping: became optional']);
  });
});

describe('a contract with little in it', () => {
  it('reads a tag and an other that come from or go to nothing', () => {
    const tagged = contract();
    const bare = contract();
    bare.types.Outcome = { union: { done: 'Ref', pending: 'unit', other: 'unit' } };
    method(tagged, 'client', 'ping').answer = 'Outcome';
    method(bare, 'client', 'ping').answer = 'Outcome';

    expect(levels(compat(tagged, bare))).toEqual([
      'breaking client/ping answer: tag status became none',
      'breaking client/ping answer: other other became none',
    ]);
    expect(levels(compat(bare, tagged))).toEqual([
      'breaking client/ping answer: tag none became status',
      'breaking client/ping answer: other none became other',
    ]);
  });

  it('reads a type that does not parse as no change', () => {
    const next = contract();
    method(next, 'client', 'ping').answer = '[[';

    expect(compat(contract(), next)).toEqual([]);
  });

  it('reads a slot in a file that had none, and in one that has none left', () => {
    const without = contract();
    delete without.slots;

    expect(levels(compat(without, contract()))).toEqual(['additive slot client.settings: added']);
    expect(levels(compat(contract(), without))).toEqual(['breaking slot client.settings: removed']);
  });
});
