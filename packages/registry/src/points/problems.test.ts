import { describe, expect, it } from 'vitest';
import { Manifest } from '../manifest/v3.ts';
import { contract, method, point, slot } from './contract.fixture.ts';
import type { PointsFile } from './file.ts';
import { definerFindings, pinAgainstSource, pinFindings, releaseFindings } from './problems.ts';

const texts = (findings: { level: string; text: string }[]) =>
  findings.map((f) => `${f.level} ${f.text}`);

function manifest(extra: Record<string, unknown>): Manifest {
  return Manifest.parse({
    schemaVersion: 3,
    id: 'tv.acme.engines',
    name: 'Engines',
    version: '1.0.0',
    ...extra,
  });
}

const defines = [
  { name: 'client', methods: ['add', 'status', 'ping'] },
  { name: 'files', version: 1, methods: ['read'] },
];

describe('definerFindings', () => {
  it('finds nothing when the manifest declares what the contract defines', () => {
    expect(definerFindings(manifest({ definesPoints: defines }), contract())).toEqual([]);
  });

  it('warns a definer with no contract file, and leaves a module that defines nothing alone', () => {
    expect(texts(definerFindings(manifest({ definesPoints: defines }), null))).toEqual([
      'warning tv.acme.engines: defines points but has no points/tv.acme.engines.json',
    ]);
    expect(definerFindings(manifest({}), null)).toEqual([]);
  });

  it('refuses a contract file that names another definer', () => {
    const file = { ...contract(), definer: 'tv.acme.other' };

    expect(texts(definerFindings(manifest({ definesPoints: defines }), file))).toEqual([
      'error points/tv.acme.engines.json: its definer is tv.acme.other, not tv.acme.engines',
    ]);
  });

  it('names a point, a method or a major on one side only', () => {
    const declared = [
      { name: 'client', version: 2, methods: ['add', 'status', 'pause'] },
      { name: 'search' },
    ];

    expect(texts(definerFindings(manifest({ definesPoints: declared }), contract()))).toEqual([
      'error tv.acme.engines/files: in the contract but not in definesPoints',
      'error tv.acme.engines/client: definesPoints says major 2, the contract 1',
      'error tv.acme.engines/client: declares method pause, which the contract lacks',
      "error tv.acme.engines/client: the contract's method ping is not in definesPoints",
      'error tv.acme.engines/search: in definesPoints but not in the contract',
    ]);
  });
});

describe('pinFindings', () => {
  const pins = new Map<string, PointsFile>([['tv.acme.engines', contract()]]);

  it('accepts entries that match the pinned majors and ids', () => {
    const speaks = manifest({
      contributes: [
        { point: 'tv.acme.engines/client', id: 'deluge' },
        { point: 'tv.acme.engines/files', version: 1 },
      ],
      consumes: [
        { point: 'tv.acme.engines/client', version: '^1' },
        { point: 'tv.acme.engines/files' },
      ],
    });

    expect(pinFindings(speaks, pins)).toEqual([]);
  });

  it('names a major the pin does not have and an id the point does not take', () => {
    const speaks = manifest({
      contributes: [
        { point: 'tv.acme.engines/client' },
        { point: 'tv.acme.engines/files', version: 2, id: 'x' },
      ],
      consumes: [
        { point: 'tv.acme.engines/client', version: '>=2' },
        { point: 'tv.acme.engines/files', version: '^1.2.0' },
      ],
    });

    expect(texts(pinFindings(speaks, pins))).toEqual([
      'error contributes tv.acme.engines/client: this point needs an id',
      'error contributes tv.acme.engines/files 2: the pinned contract is major 1',
      'error contributes tv.acme.engines/files: this point takes no id: it answers one',
      'error consumes tv.acme.engines/client >=2: the pinned contract is major 1',
    ]);
  });

  it('takes an entry that names no major for the first one', () => {
    const file = contract();
    point(file, 'files').version = 2;
    const speaks = manifest({ contributes: [{ point: 'tv.acme.engines/files' }] });

    expect(texts(pinFindings(speaks, new Map([['tv.acme.engines', file]])))).toEqual([
      'error contributes tv.acme.engines/files 1: the pinned contract is major 2',
    ]);
  });

  it('warns about a module point with no pin and refuses one the pin lacks', () => {
    const speaks = manifest({
      consumes: [
        { point: 'importer' },
        { point: 'tv.acme.other/x' },
        { point: 'tv.acme.other/y' },
        { point: 'tv.acme.engines/grab' },
        { point: 'tv.acme.engines/files', version: 'latest' },
      ],
    });

    expect(texts(pinFindings(speaks, pins))).toEqual([
      'warning no points/tv.acme.other.json for the points of tv.acme.other it speaks; run `kroma point add tv.acme.other`',
      'error consumes tv.acme.engines/grab: points/tv.acme.engines.json has no point grab',
    ]);
  });
});

describe('pinFindings for a definer with no file of its own', () => {
  it('leaves its own points to definerFindings', () => {
    const own = manifest({ contributes: [{ point: 'tv.acme.engines/files' }] });

    expect(pinFindings(own, new Map())).toEqual([]);
  });
});

describe('pinAgainstSource', () => {
  it('finds nothing in a faithful copy', () => {
    expect(pinAgainstSource(contract(), contract())).toEqual([]);
  });

  it('notes a pin behind by revisions or majors, and refuses one ahead of its source', () => {
    const source = contract();
    point(source, 'client').revision = 3;
    point(source, 'client').methods.stats = { answer: 'json', optional: true };
    point(source, 'files').version = 2;
    const pin = contract();
    pin.points.gone = { version: 1, revision: 1, answers: 'one', methods: {} };

    expect(texts(pinAgainstSource(pin, source))).toEqual([
      'note points/tv.acme.engines.json client: 2 revision(s) behind; `kroma point sync` takes them',
      'note points/tv.acme.engines.json files: the definer is at major 2',
      'error points/tv.acme.engines.json gone: the definer no longer defines it',
    ]);
    expect(texts(pinAgainstSource(source, pin)).slice(0, 2)).toEqual([
      'error points/tv.acme.engines.json client: pinned at revision 3, which the definer never published',
      'error points/tv.acme.engines.json files: pinned at major 2, which the definer never published',
    ]);
  });

  it('refuses a pin edited by hand and a source that broke a major it already published', () => {
    const pin = contract();
    pin.types.Ref = { fields: { client_ref: 'string', note: 'string' } };
    const source = contract();
    point(source, 'client').revision = 2;
    delete point(source, 'client').methods.ping;

    expect(texts(pinAgainstSource(pin, source))).toEqual([
      'error points/tv.acme.engines.json client: the definer broke major 1 (client/ping method removed; client/status ask.note field removed)',
      'note points/tv.acme.engines.json client: 1 revision(s) behind; `kroma point sync` takes them',
      'error points/tv.acme.engines.json files: differs from the definer at the same revision (files/read ask.note field removed)',
    ]);
  });

  it('holds each slot of a pin to its definer as it holds a point', () => {
    const pin = contract();
    pin.slots = { ...pin.slots, gone: { ...slot(pin, 'client.settings') } };
    const source = contract();
    slot(source, 'client.settings').revision = 2;
    source.types.ClientSettings = { fields: { clientId: 'string', readOnly: 'bool' } };

    expect(texts(pinAgainstSource(pin, source))).toEqual([
      'error points/tv.acme.engines.json slot client.settings: the definer broke major 1 (slot client.settings props.state field removed; slot client.settings props.labels field removed)',
      'note points/tv.acme.engines.json slot client.settings: 1 revision(s) behind; `kroma point sync` takes them',
      'error points/tv.acme.engines.json slot gone: the definer no longer defines it',
    ]);
  });
});

describe('releaseFindings', () => {
  const tag = 'tv.acme.engines@1.0.0';

  it('accepts a new revision for an addition and a new major for a break', () => {
    const current = contract();
    point(current, 'client').revision = 2;
    point(current, 'client').methods.stats = { answer: 'json', optional: true };
    point(current, 'files').version = 2;
    method(current, 'files', 'read').envelope = 'result';
    method(current, 'files', 'read').answer = 'string';

    expect(releaseFindings(contract(), current, tag)).toEqual([]);
  });

  it('asks for a revision, a major, or the point back', () => {
    const current = contract();
    point(current, 'client').methods.stats = { answer: 'json', optional: true };
    method(current, 'files', 'read').answer = 'string';
    method(current, 'files', 'read').envelope = 'result';
    const released = contract();
    released.points.gone = { version: 3, revision: 1, answers: 'one', methods: {} };
    current.points.extra = { version: 1, revision: 1, answers: 'one', methods: {} };

    expect(texts(releaseFindings(released, current, tag))).toEqual([
      'error tv.acme.engines/client: changed since tv.acme.engines@1.0.0 (client/stats optional method added); bump revision',
      'error tv.acme.engines/files: breaks major 1 since tv.acme.engines@1.0.0 (files/read envelope bytes became result; files/read answer bytes became string); bump version',
      'error tv.acme.engines/gone: removed since tv.acme.engines@1.0.0',
    ]);
  });

  it('refuses a major that went down', () => {
    const current = contract();
    const released = contract();
    point(released, 'files').version = 2;

    expect(texts(releaseFindings(released, current, tag))).toEqual([
      "error tv.acme.engines/files: major 1 is below tv.acme.engines@1.0.0's 2",
    ]);
  });

  it('asks a slot for a major when its props break, and takes a new revision when they grow', () => {
    const current = contract();
    current.types.ClientSettings = {
      fields: { clientId: 'u64', readOnly: 'bool', note: 'string?' },
    };
    const grown = contract();
    grown.types.ClientSettings = {
      fields: {
        clientId: 'string',
        readOnly: 'bool',
        state: 'State?',
        labels: '{[u32]}',
        note: 'string?',
      },
    };
    slot(grown, 'client.settings').revision = 2;

    expect(texts(releaseFindings(contract(), current, tag))).toEqual([
      'error slot tv.acme.engines/client.settings: breaks major 1 since tv.acme.engines@1.0.0 (slot client.settings props.state field removed; slot client.settings props.labels field removed; slot client.settings props.clientId string became u64); bump version',
    ]);
    expect(releaseFindings(contract(), grown, tag)).toEqual([]);
  });
});
