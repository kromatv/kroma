import { describe, expect, it } from 'vitest';
import { SettingRow } from './settings';

const select = {
  key: 'ratingsCountry',
  label: 'Ratings country',
  kind: 'select',
  options: ['Auto', 'CA-QC', 'DE'],
  value: 'Auto',
  applied: true,
};

describe('a settings row', () => {
  it('says what its options are codes of', () => {
    expect(SettingRow.parse({ ...select, names: 'region' }).names).toBe('region');
  });

  it('reads a kind of name it does not know as no names at all', () => {
    expect(SettingRow.parse({ ...select, names: 'currency' }).names).toBeUndefined();
  });

  it('reads a row that names nothing', () => {
    expect(SettingRow.parse(select).names).toBeUndefined();
  });

  it('carries the name of each option beside the values it stores', () => {
    const labelled = { ...select, optionLabels: ['Automatic', 'Quebec', 'Germany'] };

    expect(SettingRow.parse(labelled).optionLabels).toEqual(['Automatic', 'Quebec', 'Germany']);
  });

  it('reads option names it cannot use as no names at all', () => {
    expect(SettingRow.parse({ ...select, optionLabels: 'Automatic' }).optionLabels).toBeUndefined();
  });
});
