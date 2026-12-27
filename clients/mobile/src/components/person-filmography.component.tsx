import { PersonProfile } from '@kromatv/app';
import type { KromaClient } from '@kromatv/client';
import type { PersonDetail, SearchHit, TmdbCredit } from '@kromatv/client/media';
import { creditsOutsideLibrary, personInvolvement, personName, roleLabels } from '@kromatv/core';
import { EmptyState } from '@kromatv/ui/kit';
import type { ReactElement } from 'react';
import { useWindowDimensions } from 'react-native';
import { type CardModel, movieCard, showCard } from '#mobile/components/cards';
import { PageHeader } from '#mobile/components/page-header.component';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { Screen, SectionTitle } from '#mobile/components/ui';
import { creditCard } from '#mobile/lib/discover';
import { useT } from '#mobile/lib/i18n';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { useClient } from '#mobile/lib/session';

const metadataOf = (hit: SearchHit) =>
  hit.type === 'show' ? hit.show.metadata : hit.item.metadata;

const cardOf = (hit: SearchHit, client: KromaClient, width: number) =>
  hit.type === 'show' ? showCard(hit.show, client, width) : movieCard(hit.item, client, width);

function NoTitles({ label }: Readonly<{ label: string }>) {
  return (
    <EmptyState.Root layout="fill" icon="user-x">
      <EmptyState.Title>{label}</EmptyState.Title>
    </EmptyState.Root>
  );
}

const NONE: CardModel[] = [];

function ProviderGrid({
  profile,
  heading,
  elsewhere,
  empty,
}: Readonly<{
  profile: ReactElement;
  heading: ReactElement;
  elsewhere: CardModel[] | null;
  empty: string;
}>) {
  const others = elsewhere ?? NONE;
  return (
    <PosterGrid
      cards={others}
      header={
        <>
          {profile}
          {others.length > 0 ? heading : null}
        </>
      }
      empty={elsewhere === null ? undefined : <NoTitles label={empty} />}
    />
  );
}

function LibraryGrid({
  profile,
  cards,
  heading,
  others,
}: Readonly<{
  profile: ReactElement;
  cards: CardModel[];
  heading: ReactElement;
  others: CardModel[];
}>) {
  const t = useT();
  const both = others.length > 0;
  return (
    <PosterGrid
      cards={cards}
      header={
        <>
          {profile}
          {both ? <SectionTitle>{t('discover.sectionLibrary')}</SectionTitle> : null}
        </>
      }
      more={both ? { heading, cards: others } : undefined}
    />
  );
}

function PersonGrid({
  profile,
  cards,
  elsewhere,
}: Readonly<{ profile: ReactElement; cards: CardModel[]; elsewhere: CardModel[] | null }>) {
  const t = useT();
  const heading = (
    <SectionTitle reason={t('person.filmographyHint')}>{t('person.filmography')}</SectionTitle>
  );
  if (cards.length === 0) {
    return (
      <ProviderGrid
        profile={profile}
        heading={heading}
        elsewhere={elsewhere}
        empty={t('person.empty')}
      />
    );
  }
  return (
    <LibraryGrid profile={profile} cards={cards} heading={heading} others={elsewhere ?? NONE} />
  );
}

function usePersonCards(titles: SearchHit[], credits: TmdbCredit[] | null) {
  const t = useT();
  const client = useClient();
  const { cardW } = gridMetrics(useWindowDimensions().width);
  const cards = titles.map((hit) => cardOf(hit, client, cardW));
  const elsewhere =
    credits === null
      ? null
      : creditsOutsideLibrary(credits, titles).map(creditCard(t, client, cardW));
  return { cards, elsewhere };
}

type PersonFilmographyProps = Readonly<{
  person: string;
  titles: SearchHit[];
  detail: PersonDetail | null;
  credits: TmdbCredit[] | null;
}>;

/** One person on the phone once the library has answered: who they are, then
 *  the titles the library credits them in, then the rest of their provider
 *  filmography once `credits` is in (null while it is asked for). The note
 *  that there is nothing waits for the provider. */
export function PersonFilmography({ person, titles, detail, credits }: PersonFilmographyProps) {
  const t = useT();
  const { cards, elsewhere } = usePersonCards(titles, credits);
  const involvement = personInvolvement(titles.map(metadataOf), person);
  const name = personName(detail?.name, person) ?? t('person.unnamed');

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={name} />
      <PersonGrid
        cards={cards}
        elsewhere={elsewhere}
        profile={
          <PersonProfile
            name={name}
            detail={detail}
            portrait={detail?.profileUrl ?? involvement.profileUrl}
            roles={roleLabels(t, involvement)}
            titleCount={titles.length}
          />
        }
      />
    </Screen>
  );
}
