import { describe, expect, it } from 'vitest';
import { contract } from './contract.fixture.ts';
import { typeScriptOf } from './typescript.ts';

describe('typeScriptOf', () => {
  it('writes a struct inline, its optional fields left out or null', () => {
    const { types } = contract();

    expect(typeScriptOf(types, 'ClientSettings')).toBe(
      '{ clientId: string; readOnly: boolean; state?: "queued" | "done" | "error" | null; labels: Readonly<Record<string, ReadonlyArray<number>>> }',
    );
  });

  it('writes the structs a struct names inside it, and quotes a key that is no identifier', () => {
    const { types } = contract();
    types.Holder = { fields: { 'add-call': 'AddCall', extra: 'json', empty: 'Empty' } };
    types.Empty = { fields: {} };

    expect(typeScriptOf(types, 'Holder')).toBe(
      '{ "add-call": { client: { url: string; password: string }; label: string; hash?: string | null }; extra: unknown; empty: Record<never, never> }',
    );
  });

  it('writes a field whose type does not read as unknown', () => {
    expect(typeScriptOf({ Odd: { fields: { a: '[[' } } }, 'Odd')).toBe('{ a: unknown }');
  });

  it('writes a union, and a name the file does not define, as unknown', () => {
    const { types } = contract();

    expect(typeScriptOf(types, 'Target')).toBe('unknown');
    expect(typeScriptOf(types, 'Nowhere')).toBe('unknown');
  });
});
