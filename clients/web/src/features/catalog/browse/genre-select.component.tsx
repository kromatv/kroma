import {
  genreLabel,
  genreOfSegment,
  genreSegment,
  genreShowcaseOf,
  type Sortable,
  sizedImageUrl,
} from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  GenrePicker,
  genreIcon,
  Icon,
  selectTriggerVariants,
  styles,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { genresOf } from '#web/features/catalog/browse/browse-tallies';
import type { StyleProp, TextStyle } from 'react-native';

const ART_WIDTH = 420;

const s = styles({
  trigger: { grow: 1, shrink: 1, basis: 0, minW: 0, '@md': { grow: 0, basis: 'auto', minW: 150 } },
});

/** What a genre can be picked from: titles with the picture that stands behind them. */
export type GenreTitle = Sortable & { backdrop?: string | null };

export interface GenreSelectProps {
  titles: readonly GenreTitle[];
  genre?: string;
  onGenre: (genre: string) => void;
  onClear?: () => void;
}

function artAmong(titles: readonly GenreTitle[]) {
  const showcaseOf = genreShowcaseOf(titles);
  return (slug: string) => {
    const backdrop = showcaseOf(slug)?.backdrop;
    return backdrop ? sizedImageUrl(backdrop, ART_WIDTH) : null;
  };
}

function wordsOf(t: Translate, slug: string | undefined) {
  const label = t('browse.genres');
  if (!slug) {
    return { label, text: label };
  }
  const text = genreLabel(t, slug);
  return { label: `${label}: ${text}`, text, slug };
}

/** Every genre of the titles, each a tile under the picture of one of them.
 * Named Genres until one is picked. */
export function GenreSelect({ titles, genre, onGenre, onClear }: Readonly<GenreSelectProps>) {
  const t = useT();
  const active = genre ? genreOfSegment(genre) : undefined;
  const { label, text, slug: picked } = wordsOf(t, onClear && active);
  return (
    <GenrePicker
      genres={genresOf(titles)}
      artOf={artAmong(titles)}
      value={active ?? null}
      all={onClear ? titles.length : undefined}
      onPick={(slug) => (slug === null ? onClear?.() : onGenre(genreSegment(slug)))}
    >
      <Focusable
        label={label}
        sv={selectTriggerVariants}
        vars={{ size: 'sm', filled: true }}
        style={s.trigger}
      >
        {({ slots }) => <Face ink={slots.ink} text={text} slug={picked} />}
      </Focusable>
    </GenrePicker>
  );
}

interface FaceProps {
  ink: StyleProp<TextStyle>;
  text: string;
  slug: string | undefined;
}

function Face({ ink, text, slug }: Readonly<FaceProps>) {
  return (
    <>
      <GenreMark slug={slug} />
      <Text variant="body" lines={1} shrink={1} style={ink}>
        {text}
      </Text>
      <Box flex />
      <Icon name="chevron-down" size={16} color="textDim" />
    </>
  );
}

function GenreMark({ slug }: Readonly<{ slug: string | undefined }>) {
  if (useBreakpoint() === 'base') {
    return null;
  }
  const icon = slug ? genreIcon(slug) : 'category';
  return icon ? <Icon name={icon} size={18} color={slug ? 'accentText' : 'textMuted'} /> : null;
}
