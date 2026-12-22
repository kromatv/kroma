import { usePageWidth } from '@kromatv/app';
import { originalLanguageName, originCountryName } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, DataField, styles, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import type { DimensionValue } from 'react-native';
import { HERO_TEXT_END } from '#web/features/catalog/detail/hero-backdrop.component';
import { PAGE_GUTTER } from '#web/shared/ui/page/page';

const FIELD_GAP = { base: 24, md: 40, lg: 40, tv: 40 } as const;
const FIELD_MIN = 132;
const sDefinition = styles({
  rule: { borderTopWidth: 1, borderTopColor: 'white/8' },
});

type HeroField = Readonly<{ label: string; value: string }>;

const NOTHING: readonly string[] = [];

const isShown = (field: Readonly<{ label: string; value?: string }>): field is HeroField =>
  field.value != null;

const listed = (names: readonly string[]) => (names.length > 0 ? names.join(', ') : undefined);

type Facts = Readonly<{
  studios?: readonly string[];
  countries?: readonly string[];
  originalLanguage?: string | null;
  tags?: readonly string[];
}>;

function useFactFields({
  studios = NOTHING,
  countries = NOTHING,
  originalLanguage,
  tags = NOTHING,
}: Facts) {
  const t = useT();
  const locale = useLocale();
  const language = originalLanguage ? originalLanguageName(t, originalLanguage) : null;
  return [
    { label: t('content.fieldStudios', { count: studios.length }), value: listed(studios) },
    {
      label: t('content.fieldCountries', { count: countries.length }),
      value: listed(countries.map((country) => originCountryName(t, country, locale))),
    },
    { label: t('content.fieldOriginalLanguage'), value: language ?? undefined },
    { label: t('content.fieldTags', { count: tags.length }), value: listed(tags) },
  ];
}

type CellSize = Readonly<{ w?: DimensionValue; minW?: DimensionValue; shrink?: number }>;

function useFieldGrid(count: number) {
  const step = useBreakpoint();
  const gap = FIELD_GAP[step];
  const room = Math.min(HERO_TEXT_END, usePageWidth() - 2 * PAGE_GUTTER[step]);
  const fit = Math.max(1, Math.floor(room / (FIELD_MIN + gap)));
  const rows = Math.max(1, Math.ceil(count / fit));
  const columns = Math.ceil(count / rows);
  const size: CellSize =
    rows === 1 ? { minW: `${100 / fit}%`, shrink: 1 } : { w: `${100 / columns}%` };
  return { columns, size, gap };
}

const rowsOf = <T,>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, at) =>
    items.slice(at * size, (at + 1) * size),
  );

function FieldCell({
  field,
  size,
  gap,
}: Readonly<{ field: HeroField; size: CellSize; gap: number }>) {
  return (
    <Box {...size} pe={gap}>
      <DataField.Root size="md">
        <DataField.Label>{field.label}</DataField.Label>
        <DataField.Value>{field.value}</DataField.Value>
      </DataField.Root>
    </Box>
  );
}

/** The audio and subtitles a title plays with, the studios and the countries
 * that made it, the language it was made in and its tags, under a rule, in
 * columns that line up from one line to the next and share the whole width. On
 * a single line a long value runs on past its column while the line has room.
 * Nothing when none is known. */
export function HeroFields({
  audio,
  subtitles,
  ...facts
}: Readonly<{ audio?: string; subtitles?: string } & Facts>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const fields = [
    { label: t('content.fieldAudio'), value: audio },
    { label: t('content.fieldSubtitles'), value: subtitles },
    ...useFactFields(facts),
  ].filter(isShown);
  const grid = useFieldGrid(fields.length);
  if (fields.length === 0) {
    return null;
  }
  return (
    <Box gap={16} py={18} style={s.rule}>
      {rowsOf(fields, grid.columns).map((line) => (
        <Box key={line.map((field) => field.label).join('|')} row>
          {line.map((field) => (
            <FieldCell key={field.label} field={field} size={grid.size} gap={grid.gap} />
          ))}
        </Box>
      ))}
    </Box>
  );
}
