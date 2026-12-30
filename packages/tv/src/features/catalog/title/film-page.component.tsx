import type { KromaClient } from '@kromatv/client';
import type { ItemId, MediaCard, MediaItem } from '@kromatv/client/media';
import { directorsOf } from '@kromatv/core';
import { previewedTitle, useT } from '@kromatv/ui';
import { Box, FocusSlot, gutter, styles, useFocusNav } from '@kromatv/ui/kit';
import { EndsAtHint } from '#tv/features/catalog/detail/ends-at-hint.component';
import { FilmActions } from '#tv/features/catalog/detail/film-actions.component';
import { TvAiSuggestRow } from '#tv/features/catalog/detail/tv-ai-suggest-row.component';
import { usePopupBack } from '#tv/features/catalog/detail/use-popup-back.hook';
import { useFullItem } from '#tv/features/catalog/full-item';
import { type HeldTitle, useTitleMenu } from '#tv/features/catalog/title-menu.hook';
import { useNav, useParams } from '#tv/shared/navigation/router';
import { FilmAhead } from '#tv/shared/playback/film-ahead.component';
import { useAnswer } from '#tv/shared/use-answer.hook';
import { AlikeSlides } from './alike-slides.component';
import { FilmFacts } from './film-facts.component';
import { PeopleGrid } from './people-grid.component';
import { SameHand } from './same-hand.component';
import { TitleFrame } from './title-frame.component';
import { TitleOpening } from './title-opening.component';

const s = styles({ suggested: { px: gutter.tv } });

interface FilmPartProps {
  item: MediaCard;
  full: MediaItem | null;
}

function Opening(props: Readonly<FilmPartProps & { onPopupChange: (open: boolean) => void }>) {
  const { item, full } = props;
  const t = useT();
  const actions = (
    <>
      <FilmActions {...props} />
      <EndsAtHint title={item} />
    </>
  );

  return (
    <TitleOpening
      entry={{ type: 'movie', item }}
      kind={t('content.film')}
      badge={null}
      actions={actions}
    >
      <FilmFacts item={full} />
    </TitleOpening>
  );
}

const readAlike = (client: KromaClient, id: ItemId) => client.media.similarCards(id);

function Alike({ id, onHold }: Readonly<{ id: ItemId; onHold: (title: HeldTitle) => void }>) {
  const { value } = useAnswer(readAlike, id);

  return value?.length ? (
    <AlikeSlides entries={value.map((item) => ({ type: 'movie', item }))} onHold={onHold} />
  ) : null;
}

type RowsProps = FilmPartProps & { onHold: (title: HeldTitle) => void };

function Rows({ item, full, onHold }: Readonly<RowsProps>) {
  const { cast, crew } = full?.metadata ?? {};
  const [director] = directorsOf(crew);

  return (
    <>
      <FocusSlot at={1}>
        <PeopleGrid cast={cast} crew={crew} />
      </FocusSlot>
      <FocusSlot at={2}>
        {director ? <SameHand director={director} except={item.id} onHold={onHold} /> : null}
      </FocusSlot>
      <FocusSlot at={3}>
        <Alike id={item.id} onHold={onHold} />
      </FocusSlot>
      <FocusSlot at={4}>
        <Box style={s.suggested}>
          <TvAiSuggestRow id={item.id} />
        </Box>
      </FocusSlot>
    </>
  );
}

/** The page of a film: its opening, its people, what else its director made, then what is like it.
 *  It draws from the catalogue card at once; the rest arrives with the full item. */
export function TvFilmPage() {
  const { item } = useParams('movie');
  const full = useFullItem(item);
  const { onBack, onPopupChange } = usePopupBack(useNav().back);
  const held = useTitleMenu(onBack);
  useFocusNav({ onBack: held.onBack });

  return (
    <>
      <TitleFrame entry={{ type: 'movie', item }} clip={previewedTitle(item)}>
        <FocusSlot at={0}>
          <Opening item={item} full={full} onPopupChange={onPopupChange} />
          <FilmAhead item={full} />
        </FocusSlot>
        <Rows item={item} full={full} onHold={held.open} />
      </TitleFrame>
      {held.menu}
    </>
  );
}
