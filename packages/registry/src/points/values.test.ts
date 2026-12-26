import { describe, expect, it } from 'vitest';
import { contract } from './contract.fixture.ts';
import { type MethodDef, PointsFile } from './file.ts';
import { exampleProblems } from './values.ts';

type Answer = NonNullable<MethodDef['examples']>[number]['answer'];

const BIG = 2 ** 40;

function given(answer: string, value: Answer): string[] {
  return exampleProblems(fileWith({ answer, examples: [{ answer: value }] }));
}

function fileWith(method: MethodDef): PointsFile {
  return PointsFile.parse({
    ...contract(),
    points: { p: { version: 1, revision: 1, answers: 'one', methods: { m: method } } },
  });
}

describe('a value the type takes', () => {
  it.each([
    ['string', ''],
    ['bool', false],
    ['u8', 255],
    ['u16', 65_535],
    ['u32', 4_294_967_295],
    ['u64', BIG],
    ['i32', -2_147_483_648],
    ['i64', -BIG],
    ['f32', 0.5],
    ['f64', -0.5],
    ['json', { any: [1] }],
    ['unit', {}],
    ['unit', null],
    ['bytes', 'aGk='],
    ['string?', null],
    ['[u8]', [0, 1]],
    ['{u8}', { a: 1 }],
    ['State', 'done'],
    ['Target', { Magnet: 'magnet:?x' }],
    ['Target', { Torrent: { url: 'http://h/t' } }],
    ['Outcome', { status: 'done', client_ref: 'r' }],
    ['Outcome', { status: 'pending' }],
    ['Status', { downloaded_bytes: 4, labels: { a: 'b' } }],
    ['Unknown', 'whatever'],
    ['[unread', 'whatever'],
  ])('%s takes %j', (type, value) => {
    expect(given(type, value)).toEqual([]);
  });
});

describe('a value the type refuses', () => {
  it.each([
    ['string', 1, ': 1 is not string'],
    ['bool', 'true', ': "true" is not bool'],
    ['u8', 256, ': 256 is not u8'],
    ['u8', -1, ': -1 is not u8'],
    ['u8', 1.5, ': 1.5 is not u8'],
    ['u16', 65_536, ': 65536 is not u16'],
    ['u16', -1, ': -1 is not u16'],
    ['u32', 4_294_967_296, ': 4294967296 is not u32'],
    ['u32', -1, ': -1 is not u32'],
    ['u64', -1, ': -1 is not u64'],
    ['i32', 2_147_483_649, ': 2147483649 is not i32'],
    ['i64', 0.5, ': 0.5 is not i64'],
    ['f32', '1', ': "1" is not f32'],
    ['f64', null, ': null is not f64'],
    ['unit', { a: 1 }, ': {"a":1} is not unit'],
    ['unit', [], ': [] is not unit'],
    ['string?', 1, ': 1 is not string'],
    ['[u8]', {}, ': {} is not a list'],
    ['[u8]', [1, 'x'], '[1]: "x" is not u8'],
    ['{u8}', [1], ': [1] is not a map'],
    ['{u8}', { a: 'x' }, '.a: "x" is not u8'],
    ['State', 'lost', `: "lost" is not one of State's values`],
    ['State', 1, `: 1 is not one of State's values`],
    ['Status', 'done', ': "done" is not an object'],
    ['Status', { size: 1 }, '.size: the contract has no such key'],
    ['Status', { labels: { a: 1 } }, '.labels.a: 1 is not string'],
    ['Target', 'Magnet', ': "Magnet" is not a unit variant'],
    ['Target', { Other: 1 }, ': {"Other":1} is not one variant'],
    ['Target', { Magnet: 'a', Torrent: {} }, ': {"Magnet":"a","Torrent":{}} is not one variant'],
    ['Target', {}, ': {} is not one variant'],
    ['Target', 3, ': 3 is not one variant'],
    ['Target', { Magnet: 3 }, '.Magnet: 3 is not string'],
    ['Outcome', 'done', ': "done" is not an object'],
    ['Outcome', {}, '.status: nothing is not a variant'],
    ['Outcome', { status: 'lost' }, '.status: "lost" is not a variant'],
    ['Outcome', { status: 'done', client_ref: 1 }, '.client_ref: 1 is not string'],
  ])('%s refuses %j', (type, value, said) => {
    expect(given(type, value)).toEqual([`p/m example 1 answer${said}`]);
  });
});

describe('the examples of a method', () => {
  it('may leave out the ask, or give an empty one to a method that takes none', () => {
    const none = fileWith({ answer: 'unit', examples: [{ answer: null }, { ask: {} }] });
    const some = fileWith({ ask: 'Ref', answer: 'unit', examples: [{}] });

    expect([...exampleProblems(none), ...exampleProblems(some)]).toEqual([]);
  });

  it('are refused by their number when they ask what the method does not take', () => {
    const file = fileWith({ answer: 'unit', examples: [{}, { ask: { id: 1 } }] });

    expect(exampleProblems(file)).toEqual(['p/m example 2: the method takes no ask']);
  });

  it('are refused at the ask itself when it does not fit', () => {
    const file = fileWith({ ask: 'Ref', answer: 'unit', examples: [{ ask: { client_ref: 1 } }] });

    expect(exampleProblems(file)).toEqual(['p/m example 1 ask.client_ref: 1 is not string']);
  });

  it('say nothing of the bytes an answer holds', () => {
    const file = fileWith({ answer: 'string', envelope: 'bytes', examples: [{ answer: 1 }] });

    expect(exampleProblems(file)).toEqual([]);
  });

  it('take a union variant with nothing in it by its bare name', () => {
    const file = fileWith({ answer: 'Bare', examples: [{ answer: 'none' }, { answer: 'lost' }] });
    const types = { ...file.types, Bare: { union: { none: 'unit', some: 'string' } } };

    expect(exampleProblems({ ...file, types })).toEqual([
      'p/m example 2 answer: "lost" is not a unit variant',
    ]);
  });
});
