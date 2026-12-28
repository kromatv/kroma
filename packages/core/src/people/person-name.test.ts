import { describe, expect, it } from 'vitest';
import { personName } from './person-name';

describe('the name of a person', () => {
  it('is the provider’s own spelling when it gave one', () => {
    expect(personName('Amy Lou Adams', 'Amy Adams')).toBe('Amy Lou Adams');
  });

  it('is the one the catalogue credits otherwise', () => {
    expect(personName(undefined, 'Amy Adams')).toBe('Amy Adams');
    expect(personName(undefined, 'Agent 47')).toBe('Agent 47');
    expect(personName(undefined, '50 Cent')).toBe('50 Cent');
  });

  it('is none for a provider id', () => {
    expect(personName(undefined, '9273')).toBeNull();
  });
});
