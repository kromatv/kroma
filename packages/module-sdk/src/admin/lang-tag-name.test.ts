import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { langTagName } from './lang-tag-name';

describe('a language tag named in full', () => {
  it('is the catalog name where the catalog has one for the tag', () => {
    expect(langTagName(createTranslator('fr'), 'fr-FR', 'fr')).toBe('Français (France)');
  });

  it('is the language with its region where the catalog names only the language', () => {
    expect(langTagName(createTranslator('fr'), 'en-US', 'fr')).toBe('Anglais (États-Unis)');
    expect(langTagName(createTranslator('ja'), 'zh-CN', 'ja')).toBe('中国語（中国）');
  });

  it('is the language alone for a tag that names no region', () => {
    expect(langTagName(createTranslator('fr'), 'ko', 'fr')).toBe('Coréen');
  });

  it('is the tag itself when it is no language', () => {
    expect(langTagName(createTranslator('fr'), 'Auto', 'fr')).toBe('Auto');
  });
});
