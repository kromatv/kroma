import { describe, expect, it } from 'vitest';
import {
  cldrRelease,
  interfaceLanguages,
  joinedNames,
  regionCodes,
  sidecar,
  subdivisionCodes,
  subdivisionFiles,
  subdivisionName,
  tableSource,
} from './region-table';

const QUEBEC_FR = '<subdivision type="caqc">Québec</subdivision>';
const QUEBEC_EN = '<subdivision type="caqc">Quebec</subdivision>';

describe('interfaceLanguages', () => {
  it('puts the source language first, then every locale of the policy', () => {
    const languages = interfaceLanguages({ source: 'en', locales: { fr: {}, de: {} } });

    expect(languages).toEqual(['en', 'fr', 'de']);
  });
});

describe('regionCodes', () => {
  it('keeps the two-letter codes the engine names and drops the rest', () => {
    const codes = regionCodes();

    expect(codes).toContain('CH');
    expect(codes).toContain('DE');
    expect(codes).not.toContain('AA');
  });
});

describe('subdivisionCodes', () => {
  it('lists each subdivision of the ratings table once', () => {
    const ages = 'AR\t+13\t13\nCA-QC\t13+\t13\nCA-QC\t16+\t16\nDE\t12\t12\n';

    expect(subdivisionCodes(ages)).toEqual(['CA-QC']);
  });
});

describe('cldrRelease', () => {
  it('names the tag of a major release without its zero minor', () => {
    expect(cldrRelease('48.0')).toBe('release-48');
  });

  it('names the tag of a point release with a dash', () => {
    expect(cldrRelease('47.1')).toBe('release-47-1');
  });

  it('refuses a Node without CLDR data', () => {
    expect(() => cldrRelease(undefined)).toThrow(/full ICU/);
  });
});

describe('subdivisionFiles', () => {
  it('tries the tagged file, then the base language', () => {
    expect(subdivisionFiles('zh-Hans')).toEqual([
      'common/subdivisions/zh_Hans.xml',
      'common/subdivisions/zh.xml',
    ]);
  });
});

describe('subdivisionName', () => {
  it('reads a subdivision by its code and decodes entities', () => {
    const xml = '<subdivision type="usny">New York &amp; Co</subdivision>';

    expect(subdivisionName(xml, 'US-NY')).toBe('New York & Co');
  });

  it('keeps an entity it does not know', () => {
    const xml = '<subdivision type="usny">A &nbsp; B</subdivision>';

    expect(subdivisionName(xml, 'US-NY')).toBe('A &nbsp; B');
  });

  it('is undefined for a code the file does not name', () => {
    expect(subdivisionName(QUEBEC_FR, 'US-NY')).toBeUndefined();
  });
});

describe('joinedNames', () => {
  it('names regions and subdivisions in the language, in order', () => {
    const sources = { codes: ['CH', 'DE'], subdivisions: ['CA-QC'], own: QUEBEC_FR, english: '' };

    expect(joinedNames('fr', sources)).toBe('Suisse|Allemagne|Québec');
  });

  it('falls back to English, then to the code', () => {
    const sources = { codes: [], subdivisions: ['CA-QC', 'US-NY'], own: '', english: QUEBEC_EN };

    expect(joinedNames('fr', sources)).toBe('Quebec|US-NY');
  });

  it('refuses a name that holds the separator', () => {
    const sources = {
      codes: [],
      subdivisions: ['CA-QC'],
      own: '<subdivision type="caqc">A|B</subdivision>',
      english: '',
    };

    expect(() => joinedNames('fr', sources)).toThrow(/separator/);
  });
});

describe('tableSource', () => {
  it('writes the codes and each language row', () => {
    const source = tableSource(['CH', 'DE'], [['fr', 'Suisse|Allemagne']], 'CLDR 48.0');

    expect(source).toContain('from CLDR 48.0. Do not edit');
    expect(source).toContain('export const REGION_CODES = "CH DE";');
    expect(source).toContain('  "fr": "Suisse|Allemagne",');
  });
});

describe('sidecar', () => {
  it('credits the CLDR version the table came from', () => {
    expect(JSON.parse(sidecar('48.0'))).toEqual([
      expect.objectContaining({ name: 'Unicode CLDR', version: '48.0', license: 'Unicode-3.0' }),
    ]);
  });
});
