import { usePageWidth } from '@kromatv/app';
import type { CrewMember } from '@kromatv/client/media';
import { originalLanguageName, originCountryName, personSegment } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import {
  Box,
  CONTROL,
  DataField,
  IconButton,
  styles,
  Text,
  Tooltip,
  useBreakpoint,
  useEntryDefaults,
  useStyles,
} from '@kromatv/ui/kit';
import { Link } from '@tanstack/react-router';
import type { DimensionValue } from 'react-native';
import { HERO_TEXT_END } from '#web/features/catalog/detail/hero-backdrop.component';
import { useFocusRing } from '#web/shared/lib/style/use-focus-ring.hook';
import { PAGE_GUTTER } from '#web/shared/ui/page/page';

const FIELD_GAP = { base: 24, md: 40, lg: 40, tv: 40 } as const;
const FIELD_MIN = 132;
const sDefinition = styles({
  rule: { borderTopWidth: 1, borderTopColor: 'white/8' },
  link: { color: 'inherit', textDecorationLine: 'underline', textUnderlineOffset: 2, radius: 'xs' },
  bold: { fontWeight: '600' },
});

function DirectorLink({ person, label }: Readonly<{ person: CrewMember; label: string }>) {
  const s = useStyles(sDefinition);

  const focus = useFocusRing(s.link);
  return (
    <Link
      to="/people/$person"
      params={{ person: personSegment(person) }}
      aria-label={label}
      className={focus.className}
      {...focus.bind}
    >
      {person.name}
    </Link>
  );
}

export function DirectorsLine({ directors }: Readonly<{ directors?: CrewMember[] }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  if (!directors || directors.length === 0) {
    return null;
  }
  return (
    <Text variant="meta" color="white/72" mb={12} onArt>
      <Text variant="meta" color="white/86" style={s.bold}>
        {t('content.directedBy')}
      </Text>{' '}
      {directors.map((d, i) => (
        <span key={personSegment(d)}>
          {i > 0 ? ', ' : ''}
          <DirectorLink person={d} label={t('person.viewWorks', { name: d.name })} />
        </span>
      ))}
    </Text>
  );
}

export function ListButton({
  inList,
  onToggle,
}: Readonly<{ inList?: boolean; onToggle?: () => void }>) {
  const entryDefaults = useEntryDefaults();
  const t = useT();
  if (!onToggle) {
    return null;
  }
  const label = inList ? t('content.removeFromList') : t('content.addToList');
  return (
    <Tooltip label={label}>
      <IconButton
        diameter={CONTROL[entryDefaults.size].height}
        glyph={20}
        active={inList ?? false}
        pressed={inList ?? false}
        icon={inList ? 'bookmark-filled' : 'bookmark'}
        label={label}
        onPress={onToggle}
      />
    </Tooltip>
  );
}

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

const sameName = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'accent' }) === 0;

/** The hero's title, with the title in its original language under it when the
 * two differ by more than their case. */
export function HeroTitle({
  title,
  originalTitle,
}: Readonly<{ title: string; originalTitle: string | null | undefined }>) {
  const other = originalTitle && !sameName(originalTitle, title) ? originalTitle : null;
  return (
    <>
      <h1>
        <Text variant="h1" mb={other ? 6 : 16} onArt>
          {title}
        </Text>
      </h1>
      {other ? (
        <Text variant="label" color="white/72" mb={16} onArt>
          {other}
        </Text>
      ) : null}
    </>
  );
}
