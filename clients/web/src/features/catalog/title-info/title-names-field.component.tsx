import { TITLE_EDIT_LIMITS } from '@kromatv/client/media';
import { originCountryName, originCountryNames } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Field, TagField } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import type { ReadyInfo } from '#web/features/catalog/title-info/title-info-fields.component';
import { faceOf, personItems } from '#web/features/catalog/title-info/person-items';
import { namesShown } from '#web/features/catalog/title-info/title-info-draft';
import { resetAction } from '#web/features/catalog/title-info/title-info-reset';
import type { OriginWords } from '#web/features/catalog/title-info/title-origin-draft';
import type { TitleShown } from '#web/features/catalog/title-info/title-shown';
import {
  useLibraryGenres,
  useLibraryTags,
  usePeopleSearch,
  useStudioSearch,
} from '#web/features/catalog/title-info/use-name-suggestions.hook';
import type { ListKey } from '#web/features/catalog/title-info/use-title-info.hook';

type PageNames = (shown: TitleShown, words: OriginWords) => readonly string[];

const PAGE_NAMES: Readonly<Record<ListKey, PageNames>> = {
  genres: (shown) => shown.genres,
  tags: (shown) => shown.tags,
  studios: (shown) => shown.studios,
  directors: (shown) => shown.directors.map((person) => person.name),
  countries: (shown, { t, locale }) =>
    shown.countries.map((text) => originCountryName(t, text, locale)),
};

const LABEL = {
  genres: 'titleInfo.genres',
  tags: 'titleInfo.tags',
  studios: 'titleInfo.studios',
  directors: 'titleInfo.directors',
  countries: 'titleInfo.countries',
} as const;

const HINT = {
  genres: 'titleInfo.genresHint',
  tags: 'titleInfo.tagsHint',
  studios: 'titleInfo.studiosHint',
  directors: 'titleInfo.directorsHint',
  countries: 'titleInfo.countriesHint',
} as const;

function useNames(info: ReadyInfo, field: ListKey) {
  const words = { t: useT(), locale: useLocale() };
  const page = info.shown ? PAGE_NAMES[field](info.shown, words) : [];
  const wasWritten = info.loaded[field] !== null;
  const held = info.draft[field];
  return {
    names: namesShown(held, { page, wasWritten }),
    reset: held === null ? null : () => info.setNames(field)(null),
    resetDone: wasWritten && held === null,
    onNames: (names: string[]) => info.setNames(field)(names),
  };
}

type Shell = Readonly<{ info: ReadyInfo; field: ListKey; children: ReactNode }>;

function NamesShell({ info, field, children }: Shell) {
  const t = useT();
  const { reset, resetDone } = useNames(info, field);
  return (
    <Field.Root label={t(LABEL[field])}>
      {children}
      {resetAction(t('titleInfo.reset'), reset)}
      <Field.Hint>{resetDone ? t('titleInfo.resetNote') : t(HINT[field])}</Field.Hint>
    </Field.Root>
  );
}

type Offered = 'genres' | 'tags' | 'countries';

const PLACEHOLDER = {
  genres: 'titleInfo.genresPlaceholder',
  tags: 'titleInfo.tagPlaceholder',
  countries: 'titleInfo.countryPlaceholder',
} as const;

type OfferedProps = Readonly<{ info: ReadyInfo; field: Offered; offered: readonly string[] }>;

function OfferedNames({ info, field, offered }: OfferedProps) {
  const t = useT();
  const { names, onNames } = useNames(info, field);
  return (
    <NamesShell info={info} field={field}>
      <TagField.Root
        value={names}
        onValueChange={onNames}
        max={TITLE_EDIT_LIMITS[field]}
        placeholder={t(PLACEHOLDER[field])}
      >
        {offered.map((name) => (
          <TagField.Item key={name} value={name} />
        ))}
      </TagField.Root>
    </NamesShell>
  );
}

/** The genres, with those of the library offered as the person types. */
export function GenresField({ info }: Readonly<{ info: ReadyInfo }>) {
  return <OfferedNames info={info} field="genres" offered={useLibraryGenres()} />;
}

/** The tags, with those the library's titles already carry offered as the
 * person types. */
export function TagsField({ info }: Readonly<{ info: ReadyInfo }>) {
  return <OfferedNames info={info} field="tags" offered={useLibraryTags()} />;
}

function directorFaces(shown: TitleShown | undefined) {
  return (shown?.directors ?? []).map((person) => (
    <TagField.Tag key={person.name} value={person.name}>
      <TagField.Media src={faceOf(person.profileUrl)} />
    </TagField.Tag>
  ));
}

/** The directors, with the people TMDB knows under what is typed, each with
 * their photo and the titles they are known for. */
export function DirectorsField({ info }: Readonly<{ info: ReadyInfo }>) {
  const t = useT();
  const { names, onNames } = useNames(info, 'directors');
  const [query, setQuery] = useState('');
  const { people, loading } = usePeopleSearch(query);
  return (
    <NamesShell info={info} field="directors">
      <TagField.Root
        value={names}
        onValueChange={onNames}
        query={query}
        onQueryChange={setQuery}
        filter={false}
        loading={loading}
        max={TITLE_EDIT_LIMITS.directors}
        placeholder={t('titleInfo.personPlaceholder')}
      >
        {directorFaces(info.shown)}
        {personItems(people, TagField)}
      </TagField.Root>
    </NamesShell>
  );
}

/** The studios, with the companies TMDB knows under what is typed, each with
 * its logo and its country. */
export function StudiosField({ info }: Readonly<{ info: ReadyInfo }>) {
  const t = useT();
  const { names, onNames } = useNames(info, 'studios');
  const [query, setQuery] = useState('');
  const { studios, loading } = useStudioSearch(query);
  return (
    <NamesShell info={info} field="studios">
      <TagField.Root
        value={names}
        onValueChange={onNames}
        query={query}
        onQueryChange={setQuery}
        filter={false}
        loading={loading}
        max={TITLE_EDIT_LIMITS.studios}
        placeholder={t('titleInfo.studioPlaceholder')}
      >
        {studios.map((studio) => (
          <TagField.Item key={studio.tmdbId} value={studio.name}>
            <TagField.Media src={faceOf(studio.logoUrl)} logo />
            {studio.country ? <TagField.Hint>{studio.country}</TagField.Hint> : null}
          </TagField.Item>
        ))}
      </TagField.Root>
    </NamesShell>
  );
}

/** The countries that made the title, with every country offered as the
 * person types, named in their language. */
export function CountriesField({ info }: Readonly<{ info: ReadyInfo }>) {
  const offered = originCountryNames(useT(), useLocale());
  return <OfferedNames info={info} field="countries" offered={offered} />;
}
