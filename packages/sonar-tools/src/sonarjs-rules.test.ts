import { describe, expect, it, vi } from 'vitest';
import { nativeRules } from './sonarjs-rules';

const at = vi.hoisted(
  () => (key: string) => `https://sonarsource.github.io/rspec/#/rspec/${key}/javascript`,
);
const { documented, typed } = vi.hoisted(() => ({
  documented: (key: string) => ({ meta: { docs: { url: at(key) } } }),
  typed: (key: string) => ({ meta: { docs: { url: at(key), requiresTypeChecking: true } } }),
}));

vi.mock('eslint-plugin-sonarjs', () => ({
  default: {
    rules: {
      'cognitive-complexity': documented('S3776'),
      'class-name': documented('S101'),
      'content-length': documented('S5693'),
      'max-switch-cases': documented('S1479'),
      'no-hardcoded-passwords': documented('S2068'),
      'no-hardcoded-secrets': documented('S6418'),
      'no-nested-functions': documented('S2004'),
      'old-link': { meta: { docs: { url: 'https://jira.test/browse/RSPEC-1234' } } },
      'needs-types': typed('S4123'),
      undocumented: {},
    },
  },
}));

const severities = (active: [string, Record<string, string>][]) =>
  Object.fromEntries(nativeRules(new Map(active)).map(({ rule, severity }) => [rule, severity]));

describe('nativeRules', () => {
  it('turns on each active rule the plugin has, found by its Sonar key', () => {
    const native = nativeRules(
      new Map([
        ['S1234', {}],
        ['S9999', {}],
      ]),
    );

    expect(native).toEqual([{ key: 'S1234', rule: 'sonarjs/old-link', severity: 'error' }]);
  });

  it('leaves out a rule that needs types, which oxlint cannot give it', () => {
    expect(nativeRules(new Map([['S4123', {}]]))).toEqual([]);
  });

  it('hands each rule what the profile sets on it', () => {
    const active: [string, Record<string, string>][] = [
      ['S3776', { threshold: '15' }],
      ['S101', { format: '^[A-Z]' }],
      ['S5693', { fileUploadSizeLimit: '8', standardSizeLimit: '2' }],
      ['S1479', { maximum: '30' }],
      ['S2068', { passwordWords: 'pwd,pass' }],
      ['S6418', { secretWords: 'key', randomnessSensibility: '3.5' }],
      ['S2004', { max: '4' }],
    ];

    expect(severities(active)).toEqual({
      'sonarjs/cognitive-complexity': ['error', 15],
      'sonarjs/class-name': ['error', { format: '^[A-Z]' }],
      'sonarjs/content-length': ['error', { fileUploadSizeLimit: 8, standardSizeLimit: 2 }],
      'sonarjs/max-switch-cases': ['error', 30],
      'sonarjs/no-hardcoded-passwords': ['error', { passwordWords: ['pwd', 'pass'] }],
      'sonarjs/no-hardcoded-secrets': ['error', { secretWords: 'key', randomnessSensibility: 3.5 }],
      'sonarjs/no-nested-functions': ['error', { threshold: 4 }],
    });
  });

  it('refuses a parameter nobody mapped, naming it', () => {
    expect(() => nativeRules(new Map([['S1234', { max: '3', min: '1' }]]))).toThrow(
      'sonarjs/old-link (S1234) takes max,min: map them in OPTIONS',
    );
    expect(() => nativeRules(new Map([['S1234', { max: '3' }]]))).toThrow('takes max: map');
  });
});
