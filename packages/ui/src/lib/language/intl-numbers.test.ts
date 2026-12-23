import { afterEach, describe, expect, it, vi } from 'vitest';
import { decimal, formatBytes, formatCount, formatGigabytes, formatMbps } from './intl-numbers';
import { english, french, german, korean, wordless } from './language.fixture';

describe('decimal', () => {
  it('separates with a comma in French and a period in English', () => {
    expect(decimal(french, 1.5)).toBe('1,5');
    expect(decimal(english, 1.5)).toBe('1.5');
    expect(decimal(french, 2)).toBe('2,0');
  });

  it('honors a requested digit count, rounding', () => {
    expect(decimal(french, Math.PI, 2)).toBe('3,14');
    expect(decimal(french, Math.PI, 0)).toBe('3');
    expect(decimal(english, Math.E, 3)).toBe('2.718');
  });
});

describe('formatCount', () => {
  it('groups thousands the way toLocaleString does', () => {
    for (const n of [0, 7, 1064, 1234567]) {
      for (const language of [french, english]) {
        expect(formatCount(language, n)).toBe(n.toLocaleString(language.locale));
      }
    }
  });
});

describe('formatBytes', () => {
  it('returns the smallest unit for zero and negatives', () => {
    expect(formatBytes(french, 0)).toBe('0 o');
    expect(formatBytes(french, -100)).toBe('0 o');
    expect(formatBytes(english, 0)).toBe('0 B');
  });

  it('reads a missing byte count as zero', () => {
    expect(formatBytes(english, Number.NaN)).toBe('0 B');
  });

  it('rounds a fractional byte count up rather than reading it as 512', () => {
    expect(formatBytes(french, 0.5)).toBe('1 o');
    expect(formatBytes(english, 0.5)).toBe('1 B');
  });

  it('keeps bytes and kilobytes at zero decimals', () => {
    expect(formatBytes(french, 500)).toBe('500 o');
    expect(formatBytes(french, 1024)).toBe('1 Ko');
    expect(formatBytes(french, 1536)).toBe('2 Ko');
    expect(formatBytes(english, 1536)).toBe('2 KB');
  });

  it('shows one decimal from megabytes up, below a mantissa of 100', () => {
    expect(formatBytes(french, 1024 ** 2)).toBe('1,0 Mo');
    expect(formatBytes(english, 5 * 1024 ** 2)).toBe('5.0 MB');
    expect(formatBytes(english, 1024 ** 3)).toBe('1.0 GB');
    expect(formatBytes(french, 1024 ** 5)).toBe('1,0 Po');
  });

  it('drops the decimal once the mantissa reaches 100', () => {
    expect(formatBytes(french, 150 * 1024 ** 2)).toBe('150 Mo');
    expect(formatBytes(french, 100 * 1024 ** 2)).toBe('100 Mo');
  });

  it('caps the unit at petabytes for huge inputs', () => {
    expect(formatBytes(french, 1024 ** 6)).toBe('1024 Po');
    expect(formatBytes(english, 1024 ** 6)).toBe('1024 PB');
  });

  it('writes the units the language catalog gives', () => {
    expect(formatBytes(korean, 1024 ** 3)).toBe('1.0 GB');
    expect(formatBytes(german, 1.5 * 1024 ** 3)).toBe('1,5 GB');
  });
});

describe('formatGigabytes', () => {
  it('writes a size picked in gigabytes with the locale unit and no forced decimal', () => {
    expect(formatGigabytes(french, 40)).toBe('40 Go');
    expect(formatGigabytes(english, 40)).toBe('40 GB');
    expect(formatGigabytes(korean, 256)).toBe('256 GB');
  });

  it('keeps a fraction with the locale separator', () => {
    expect(formatGigabytes(french, 1.5)).toBe('1,5 Go');
    expect(formatGigabytes(english, 1.5)).toBe('1.5 GB');
  });
});

describe('formatMbps', () => {
  it('gives one decimal in the locale, and reads a NaN as zero', () => {
    expect(formatMbps(french, 5)).toBe('5,0');
    expect(formatMbps(french, 12.34)).toBe('12,3');
    expect(formatMbps(english, 12.34)).toBe('12.3');
    expect(formatMbps(english, Number.NaN)).toBe('0.0');
  });
});

function loadWithoutIntl() {
  vi.resetModules();
  vi.stubGlobal('Intl', undefined);
  return import('./intl-numbers');
}

describe('an engine with no Intl at all', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('still separates the decimals and the thousands', async () => {
    const plain = await loadWithoutIntl();

    expect(plain.decimal(french, 1.25, 1)).toBe('1,3');
    expect(plain.decimal(english, 1.5)).toBe('1.5');
    expect(plain.formatCount(french, 1234567)).toBe((1234567).toLocaleString('fr'));
    expect(plain.formatCount(english, 1064)).toBe('1,064');
    expect(plain.formatCount(english, 0)).toBe('0');
    expect(plain.formatCount(english, 999)).toBe('999');
    expect(plain.formatCount(english, 123456)).toBe('123,456');
  });

  it('keeps the sign of a negative count, and three decimals at most', async () => {
    const plain = await loadWithoutIntl();

    expect(plain.formatCount(english, -1234.56789)).toBe('-1,234.567');
  });

  it('takes the separators and the units from the language catalog', async () => {
    const plain = await loadWithoutIntl();

    expect(plain.formatBytes(french, 1.5 * 1024 ** 3)).toBe('1,5 Go');
    expect(plain.formatCount(french, 1234.5)).toBe('1\u202F234,5');
    expect(plain.formatBytes(german, 1.5 * 1024 ** 3)).toBe('1,5 GB');
    expect(plain.formatCount(german, 1234.5)).toBe('1.234,5');
    expect(plain.formatGigabytes(german, 1500)).toBe('1.500 GB');
  });

  it('writes the plain separators for a catalog that gives no sample', async () => {
    const plain = await loadWithoutIntl();

    expect(plain.formatCount(wordless, 1234.5)).toBe('1,234.5');
    expect(plain.decimal(wordless, 1.5)).toBe('1.5');
  });
});
