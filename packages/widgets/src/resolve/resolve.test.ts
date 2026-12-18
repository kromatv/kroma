import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import cases from '../../conformance/resolve.json';
import { FamilyTemplate } from '../template/schema';
import { resolveFamily } from './resolve';

const Case = z.object({
  name: z.string(),
  template: FamilyTemplate,
  data: z.unknown(),
  expected: z.unknown(),
});

describe('resolveFamily', () => {
  it.each(z.array(Case).parse(cases))('$name', ({ template, data, expected }) => {
    expect(resolveFamily(template, data)).toEqual(expected);
  });
});
