import { useT } from '@kromatv/ui';
import {
  Box,
  FocusScroll,
  PersonCard,
  PosterCard,
  type PosterCaption,
  Rail,
  styles,
  Text,
  TopFade,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { usePaneTop } from '#tv/features/catalog/search/pane-top.hook';
import { PosterSection } from '#tv/features/catalog/search/poster-section.component';
import { SearchSuggestions } from '#tv/features/catalog/search/search-suggestions.component';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

export interface SearchResult {
  id: string;
  title: string;
  /** Where the name stands: an episode wears the poster of its series, which does not say it. */
  caption: PosterCaption;
  poster: string | null;
  colors: [string, string];
  onOpen: () => void;
  onLongPress?: () => void;
}

export interface SearchSection {
  key: string;
  title: string;
  hits: SearchResult[];
}

export interface SearchPerson {
  id: string;
  name: string;
  photo: string | null;
  titles: number;
  onOpen: () => void;
}

interface AnswersProps {
  people: readonly SearchPerson[];
  sections: readonly SearchSection[];
  width?: number;
}

interface TvSearchResultsProps extends AnswersProps {
  /** The search they answer, empty while none is: titles are offered then. */
  found: string;
  /** OK held on a title offered before a search. */
  onHold: (title: HeldTitle) => void;
  header?: ReactNode;
}

const s = styles({
  scroll: { flex: true, minH: 0 },
  content: { px: 20, pb: 34, gap: 34 },
});

function People({ people }: Readonly<Pick<AnswersProps, 'people'>>) {
  const t = useT();
  if (people.length === 0) {
    return null;
  }
  return (
    <Box gap={18}>
      <Text variant="subheadingTv" accessibilityRole="header">
        {t('search.people')}
      </Text>
      <Rail.Root inset={6} grow={false}>
        {people.map((person) => (
          <PersonCard
            key={person.id}
            name={person.name}
            role={t('person.titleCount', { count: person.titles })}
            photo={person.photo}
            label={t('person.viewWorks', { name: person.name })}
            onPress={person.onOpen}
          />
        ))}
      </Rail.Root>
    </Box>
  );
}

function Answers({ people, sections, width }: Readonly<AnswersProps>) {
  const t = useT();
  const found = sections.filter(({ hits }) => hits.length > 0);
  if (found.length === 0 && people.length === 0) {
    return (
      <Text variant="leadTv" color="textDim">
        {t('search.noResults')}
      </Text>
    );
  }
  return (
    <>
      <People people={people} />
      {found.map(({ key, title, hits }) => (
        <PosterSection key={key} title={title} width={width}>
          {hits.map((hit) => (
            <PosterCard
              key={hit.id}
              title={hit.title}
              caption={hit.caption}
              art={hit.poster}
              tint={hit.colors}
              onPress={hit.onOpen}
              onLongPress={hit.onLongPress}
            />
          ))}
        </PosterSection>
      ))}
    </>
  );
}

/** What a search found, in a pane that scrolls beside the keys, or what is offered before it. */
export function TvSearchResults(props: Readonly<TvSearchResultsProps>) {
  const { found, onHold, header, ...answers } = props;
  const { drawnFor, onScrolledChange } = usePaneTop(found);
  return (
    <TopFade style={s.scroll}>
      <FocusScroll
        key={drawnFor}
        style={s.scroll}
        contentStyle={s.content}
        offsetFromStart={80}
        onScrolledChange={onScrolledChange}
      >
        {header}
        {found ? (
          <Answers {...answers} />
        ) : (
          <SearchSuggestions width={answers.width} onHold={onHold} />
        )}
      </FocusScroll>
    </TopFade>
  );
}
