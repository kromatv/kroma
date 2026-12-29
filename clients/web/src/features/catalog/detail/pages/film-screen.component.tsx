import { AlikeTitles, CastFaces, SameHand, FileFacts, TitleStory } from '@kromatv/app';
import { ItemId, type MediaCard } from '@kromatv/client/media';
import { classes, styles } from '@kromatv/ui/kit';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import { DirectorsLine } from '#web/features/catalog/detail/hero/directors-line.component';
import { HeroFields } from '#web/features/catalog/detail/hero/hero-fields.component';
import { TitleOpening } from '#web/features/catalog/detail/pages/title-opening.component';
import { AiSuggestRail } from '#web/features/catalog/detail/rails/ai-suggest-rail.component';
import type { TitleDetailProps } from '#web/features/catalog/detail/title-detail.component';
import { usePlayTitle } from '#web/features/catalog/detail/use-play-title.hook';
import { useTitleRequest } from '#web/features/catalog/detail/use-title-request.hook';
import { useTitleCommands } from '#web/features/catalog/commands/use-title-commands.hook';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { page } from '#web/shared/ui';

const s = styles({ page: { minWidth: 0, pb: 80 } });

function FilmParts({ view }: Readonly<{ view: TitleView }>) {
  const held = heldTitle(view);
  const [director] = view.directors;
  return (
    <>
      <TitleStory tagline={view.tagline} overview={view.overview}>
        <DirectorsLine directors={view.directors} />
      </TitleStory>
      <CastFaces cast={view.cast} crew={view.crew} />
      {held && director ? <SameHand director={director} except={held.id} /> : null}
      {held ? (
        <FileFacts item={held.playable}>
          <HeroFields {...view} />
        </FileFacts>
      ) : null}
    </>
  );
}

interface FilmScreenProps extends Omit<TitleDetailProps, 'season' | 'similar'> {
  similar: readonly MediaCard[];
}

/** The page of a film on the server: its story, who made it, its file in words, then what is like it. */
export function FilmScreen({
  initial,
  similar,
  together,
  ahead: Ahead,
}: Readonly<FilmScreenProps>) {
  const { view, busy, onRequestClick } = useTitleRequest(initial);
  const play = usePlayTitle();
  const held = heldTitle(view);
  useTitleCommands(view, play);
  return (
    <main className={classes(s.page)}>
      <TitleOpening
        view={view}
        busy={busy}
        onPlay={play}
        onRequest={onRequestClick}
        together={together}
      />
      <div className={classes(page.gutter)}>
        <FilmParts view={view} />
        <AlikeTitles entries={similar.map((item) => ({ type: 'movie', item }))} />
      </div>
      {held ? <AiSuggestRail id={ItemId.parse(held.id)} /> : null}
      {held && Ahead ? <Ahead key={held.playable.id} id={held.playable.id} /> : null}
    </main>
  );
}
