import { expect, it } from 'vitest';
import { z } from 'zod';
import { readSchemasPlainly } from './plain-schemas';

it('writes no code for the schemas of the television', () => {
  readSchemasPlainly();

  const { jitless } = z.config();
  z.config({ jitless: undefined });

  expect(jitless).toBe(true);
});
