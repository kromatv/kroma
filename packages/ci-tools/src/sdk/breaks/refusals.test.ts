import { describe, expect, it } from 'vitest';
import type { Question } from './probe';
import { breaksIn } from './refusals';

const ask = (name: string, kind: Question['kind']): Question => ({
  id: `kit ${name}`,
  entry: 'kit',
  name,
  kind,
});

const QUESTIONS = [ask('Card', 'gone'), ask('Card', 'Props'), ask('Card', 'Takes')];

const refusal = (line: number, message: string) =>
  `breaks/questions.ts(${line},14): error TS2322: ${message}`;

describe('breaksIn', () => {
  it('says only that a name is gone, whatever else is refused of it', () => {
    const output = [
      refusal(2, "Module 'kit' has no exported member 'Card'."),
      refusal(3, "Property 'gap' is missing in type '{}'."),
      refusal(4, "Types of property 'tone' are incompatible."),
    ].join('\n');

    expect(breaksIn(output, QUESTIONS)).toEqual([
      { entry: 'kit', name: 'Card', about: ['Card'], says: 'is gone' },
    ]);
  });

  it('is about the innermost property, for the reason given last and with no path', () => {
    const output = refusal(
      4,
      [
        "Type 'A' is not assignable to type 'B'.",
        "  Types of property 'Root' are incompatible.",
        "    Types of property 'flex' are incompatible.",
        `      Type 'import("/tmp/released").Wide' is not assignable to type 'number'.`,
      ].join('\n'),
    );

    expect(breaksIn(output, QUESTIONS)).toEqual([
      {
        entry: 'kit',
        name: 'Card',
        about: ['flex'],
        says: "Type 'Wide' is not assignable to type 'number'.",
      },
    ]);
  });

  it('is about every property missing, as far as the compiler names them', () => {
    const missing =
      "Type '{ a: 1; }' is missing the following properties from type '{ b: unknown; }': gap, tone, size, wide, and 2 more.";

    expect(breaksIn(refusal(3, missing), QUESTIONS)).toEqual([
      {
        entry: 'kit',
        name: 'Card',
        about: ['gap', 'tone', 'size', 'wide'],
        says: 'no longer taken',
      },
    ]);
  });

  it('is about the export when the compiler names no property', () => {
    const output = refusal(4, "Type 'string' is not assignable to type 'number'.");

    expect(breaksIn(output, QUESTIONS)).toMatchObject([{ about: ['Card'] }]);
  });

  it('says once what refuses both questions, and passes over a line it did not write', () => {
    const missing = "Property 'Title' is missing in type '{}'.";
    const output = [refusal(1, 'the import'), refusal(3, missing), refusal(4, missing)].join('\n');

    expect(breaksIn(output, QUESTIONS)).toEqual([
      { entry: 'kit', name: 'Card', about: ['Title'], says: 'no longer taken' },
    ]);
  });
});
