import { type MethodDef, type PointContract, PointsFile, type SlotContract } from './file.ts';

/** A small contract with one point of each kind of method, read fresh each call
 *  so a test can change it freely. */
function client(): unknown {
  return {
    version: 1,
    revision: 1,
    answers: 'named',
    methods: {
      add: {
        ask: 'AddCall',
        answer: 'string',
        examples: [
          { ask: { client: { url: 'http://127.0.0.1:9' }, label: 'tv' }, answer: 'ref-1' },
        ],
      },
      status: { ask: 'Ref', answer: 'Status?', envelope: 'bare' },
      statuses: { ask: 'Refs', answer: '[Status]', optional: true },
      ping: { answer: 'unit' },
    },
  };
}

const files = {
  version: 1,
  revision: 2,
  answers: 'one',
  methods: { read: { ask: 'Ref', answer: 'bytes', envelope: 'bytes' } },
};

function types(): unknown {
  return {
    Client: { fields: { url: 'string', password: { type: 'string', secret: true } } },
    AddCall: {
      fields: { client: 'Client', label: 'string', hash: { type: 'string?', omit: 'none' } },
    },
    Ref: { fields: { client_ref: 'string' } },
    Refs: { fields: { client_refs: '[string]' } },
    State: { enum: ['queued', 'done', 'error'], other: 'error' },
    Status: {
      fields: {
        client_ref: 'string',
        state: 'State',
        peers: 'u32',
        labels: '{string}',
        lifetime_downloaded_bytes: { type: 'u64', aliases: ['downloaded_bytes'] },
      },
    },
    ClientSettings: {
      fields: { clientId: 'string', readOnly: 'bool', state: 'State?', labels: '{[u32]}' },
    },
    Target: { union: { Magnet: 'string', Torrent: { fields: { url: 'string' } } } },
    Outcome: {
      union: { done: 'Ref', pending: 'unit', other: 'unit' },
      tag: 'status',
      other: 'other',
    },
  };
}

/** A small contract with a method of each kind, read fresh on each call so a
 *  test can change it freely. */
export function contract(): PointsFile {
  return PointsFile.parse({
    definer: 'tv.acme.engines',
    points: { client: client(), files },
    slots: {
      'client.settings': {
        kind: 'panel',
        version: 1,
        revision: 1,
        props: 'ClientSettings',
        doc: "A client's own settings.",
      },
    },
    types: types(),
  });
}

/** The point `name` of `file`, which a test knows is there. */
export function point(file: PointsFile, name: string): PointContract {
  const found = file.points[name];
  if (!found) {
    throw new Error(`the fixture has no point ${name}`);
  }
  return found;
}

/** The slot `name` of `file`, which a test knows is there. */
export function slot(file: PointsFile, name: string): SlotContract {
  const found = file.slots?.[name];
  if (!found) {
    throw new Error(`the fixture has no slot ${name}`);
  }
  return found;
}

/** The method `name` of the point `of`, which a test knows is there. */
export function method(file: PointsFile, of: string, name: string): MethodDef {
  const found = point(file, of).methods[name];
  if (!found) {
    throw new Error(`the fixture has no method ${of}/${name}`);
  }
  return found;
}
