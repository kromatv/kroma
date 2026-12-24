import { useT } from '@kromatv/module-sdk';
import { useCallback } from 'react';
import { factLabel } from './fact-labels';
import { LANGUAGE_PRESETS } from './language-presets';
import type { Condition } from './rules-schemas';

type Translate = ReturnType<typeof useT>;

function languageName(t: Translate, tag: string): string {
  const preset = LANGUAGE_PRESETS.find((one) => one.value === tag);
  return preset ? t(preset.labelKey) : tag || t('acq.anyValue');
}

function range(t: Translate, from: string | null, to: string | null): string {
  if (from && to) {
    return t('acq.rangeBetween', { from, to });
  }
  if (from) {
    return t('acq.rangeFrom', { from });
  }
  if (to) {
    return t('acq.rangeTo', { to });
  }
  return t('acq.anyValue');
}

function gigabytes(t: Translate, size: number | null): string | null {
  return size === null ? null : t('format.size.gigabytes', { size });
}

function year(value: number | null): string | null {
  return value === null ? null : String(value);
}

function audioValue(t: Translate, condition: Extract<Condition, { type: 'audio' }>): string {
  const parts = [
    condition.codec ? factLabel(condition.codec) : null,
    condition.minChannels == null
      ? null
      : t('acq.channelsAtLeast', { count: condition.minChannels }),
  ].filter((part) => part !== null);
  return parts.length === 0 ? t('acq.anyValue') : parts.join(' · ');
}

type Valued = Extract<Condition, { value: unknown }>;
type Measured = Extract<Condition, { type: 'audio' | 'size' | 'year' }>;

function namedValue(t: Translate, condition: Valued): string {
  switch (condition.type) {
    case 'language':
    case 'subtitle':
      return languageName(t, condition.value);
    case 'indexerFlag':
      return t(`acq.flag.${condition.value}`);
    case 'releaseType':
      return t(`acq.releaseType.${condition.value}`);
    default:
      return condition.value ? factLabel(condition.value) : t('acq.anyHdr');
  }
}

function measuredValue(t: Translate, condition: Measured): string {
  switch (condition.type) {
    case 'audio':
      return audioValue(t, condition);
    case 'size':
      return range(t, gigabytes(t, condition.minGb), gigabytes(t, condition.maxGb));
    case 'year':
      return range(t, year(condition.min), year(condition.max));
  }
}

function testedValue(t: Translate, condition: Condition): string {
  if ('pattern' in condition) {
    return condition.pattern || t('acq.anyValue');
  }
  return 'value' in condition ? namedValue(t, condition) : measuredValue(t, condition);
}

/** What one condition tests, as a reader reads it: « Langue audio = VFF
 *  (France) ». The mode it is in is said by whatever draws the line. */
export function useConditionText(): (condition: Condition) => string {
  const t = useT();
  return useCallback(
    (condition) => {
      const key = `acq.condition.${condition.type}`;
      return `${t(key)} = ${testedValue(t, condition)}`;
    },
    [t],
  );
}
