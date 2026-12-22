import { intlLocale } from '@kromatv/i18n';
import { useLocale } from '@kromatv/module-sdk';

const MEGABYTE = 1024 ** 2;
const GIGABYTE = 1024 ** 3;
const TERABYTE = 1024 ** 4;

/** Writes a number of bytes the way the reader's language does, with no decimal on a whole amount. */
export function useSize(): (bytes: number) => string {
  const locale = intlLocale(useLocale());
  return (bytes) => {
    const [unit, size] = unitOf(bytes);
    return new Intl.NumberFormat(locale, { style: 'unit', unit, maximumFractionDigits: 1 }).format(
      bytes / size,
    );
  };
}

function unitOf(bytes: number): [unit: string, size: number] {
  if (bytes >= TERABYTE) {
    return ['terabyte', TERABYTE];
  }
  return bytes >= GIGABYTE ? ['gigabyte', GIGABYTE] : ['megabyte', MEGABYTE];
}
