import { describe, expect, it } from 'vitest';
import { personSegment } from './person-segment';

describe('personSegment', () => {
  it('reaches a person by the provider id their credit kept', () => {
    expect(personSegment({ name: "Conan O'Brien", tmdbId: 10859 })).toBe('10859');
  });

  it('falls back to the folded name for a credit stored before ids were kept', () => {
    expect(personSegment({ name: "Conan O'Brien" })).toBe('conan-o-brien');
    expect(personSegment({ name: 'Timothée Chalamet', tmdbId: null })).toBe('timothee-chalamet');
  });
});
