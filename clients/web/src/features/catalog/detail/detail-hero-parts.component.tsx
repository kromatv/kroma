import type { CrewMember } from '@kromatv/client/media';
import { originalLanguageName, originCountryName, personSegment } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import {
  Box,
  CONTROL,
  classes,
  color,
  DataField,
  IconButton,
  styles,
  Text,
  Tooltip,
  useEntryDefaults,
  useStyles,
} from '@kromatv/ui/kit';
import { Link } from '@tanstack/react-router';
import { useFocusRing } from '#web/shared/lib/style/use-focus-ring.hook';

const FIELD_GAP_X = { base: 24, md: 44 } as const;
const sDefinition = styles({
  rule: { borderTopWidth: 1, borderTopColor: 'white/8' },
  link: { color: 'inherit', textDecorationLine: 'underline', textUnderlineOffset: 2, radius: 'xs' },
  bold: { fontWeight: '600' },
  title: {
    textShadow: [
      `0 0 2px ${color('black/55')}`,
      `0 2px 8px ${color('black/55')}`,
      `0 8px 30px ${color('black/60')}`,
    ].join(', '),
  },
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
    <Text variant="meta" color="white/60" mb={12}>
      <Text variant="meta" color="white/80" style={s.bold}>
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

type Made = Readonly<{
  studios?: readonly string[];
  countries?: readonly string[];
  originalLanguage?: string | null;
}>;

function useMadeFields({ studios = NOTHING, countries = NOTHING, originalLanguage }: Made) {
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
  ];
}

/** The audio and subtitles a title plays with, the studios and the countries
 * that made it and the language it was made in, under a rule. Nothing when
 * none is known. */
export function HeroFields({
  audio,
  subtitles,
  ...made
}: Readonly<{ audio?: string; subtitles?: string } & Made>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const fields = [
    { label: t('content.fieldAudio'), value: audio },
    { label: t('content.fieldSubtitles'), value: subtitles },
    ...useMadeFields(made),
  ].filter(isShown);
  if (fields.length === 0) {
    return null;
  }
  return (
    <Box row wrap gapX={FIELD_GAP_X} gapY={16} py={18} style={s.rule}>
      {fields.map((field) => (
        <DataField.Root key={field.label} size="md">
          <DataField.Label>{field.label}</DataField.Label>
          <DataField.Value>{field.value}</DataField.Value>
        </DataField.Root>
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
  const s = useStyles(sDefinition);
  const other = originalTitle && !sameName(originalTitle, title) ? originalTitle : null;
  return (
    <>
      <h1 className={classes(s.title)}>
        <Text variant="h1" mb={other ? 6 : 16}>
          {title}
        </Text>
      </h1>
      {other ? (
        <Text variant="label" color="white/72" mb={16}>
          {other}
        </Text>
      ) : null}
    </>
  );
}
