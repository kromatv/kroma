import type { ArtOffer, ArtOffers } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  EmptyState,
  Grid,
  Section,
  Select,
  Skeleton,
  styles,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';

import { ART_SHAPE } from '#web/features/catalog/artwork/art-shape';
import { ArtworkOffer } from '#web/features/catalog/artwork/artwork-offer.component';
import {
  EVERY_LANGUAGE,
  type OfferLanguage,
  offerLanguages,
  offersIn,
} from '#web/features/catalog/artwork/offer-languages';
import type { ArtChoices } from '#web/features/catalog/artwork/use-art-offers.hook';
import type { Slots } from '#web/features/catalog/artwork/use-chosen-art.hook';

const s = styles({ more: { self: 'center' } });

type OfferedRole = keyof ArtOffers;

const PAGE = 48;
const WAITING = ['1', '2', '3', '4', '5', '6'];

function Tiles({ role, children }: Readonly<{ role: OfferedRole; children: ReactNode }>) {
  const phone = useBreakpoint() === 'base';
  return (
    <Grid min={ART_SHAPE[role].tile} columns={phone ? 2 : undefined} gap={16} rowGap={20}>
      {children}
    </Grid>
  );
}

function LanguageFilter({
  languages,
  value,
  onValueChange,
}: Readonly<{
  languages: readonly OfferLanguage[];
  value: string;
  onValueChange: (language: string) => void;
}>) {
  const t = useT();
  if (languages.length < 2) {
    return null;
  }
  return (
    <Select.Root label={t('common.language')} value={value} onValueChange={onValueChange}>
      <Select.Trigger size="sm" />
      <Select.Item value={EVERY_LANGUAGE} label={t('common.languageAll')} />
      {languages.map((language) => (
        <Select.Item key={language.value} {...language} />
      ))}
    </Select.Root>
  );
}

function Loading({ role }: Readonly<{ role: OfferedRole }>) {
  return (
    <Tiles role={role}>
      {WAITING.map((one) => (
        <Skeleton key={one} aspect={ART_SHAPE[role].aspect} radius="md" />
      ))}
    </Tiles>
  );
}

function NothingOffered({ choices }: Readonly<{ choices: ArtChoices }>) {
  const t = useT();
  const { failed, retry } = choices;
  return (
    <EmptyState.Root size="sm" icon={failed ? 'wifi-off' : 'photo'}>
      <EmptyState.Title>
        {t(failed ? 'artwork.offersFailed' : 'artwork.offersNone')}
      </EmptyState.Title>
      {failed ? (
        <EmptyState.Actions>
          <Button variant="glass" size="sm" label={t('error.retry')} onPress={retry} />
        </EmptyState.Actions>
      ) : null}
    </EmptyState.Root>
  );
}

type WallProps = Readonly<{ role: OfferedRole; offers: readonly ArtOffer[]; slots: Slots }>;

function stateOf(slots: Slots, file: string) {
  if (slots.busy === null) {
    return 'open';
  }
  return slots.picking === file ? 'picking' : 'waiting';
}

function More({ count, onPress }: Readonly<{ count: number; onPress: () => void }>) {
  const t = useT();
  return count > 0 ? (
    <Button
      variant="glass"
      size="sm"
      label={t('artwork.showMore', { count })}
      onPress={onPress}
      style={s.more}
    />
  ) : null;
}

function Wall({ role, offers, slots }: WallProps) {
  const t = useT();
  const [room, setRoom] = useState(PAGE);
  return (
    <Box gap={20}>
      <Box role="radiogroup" accessibilityLabel={t(`artwork.${role}`)}>
        <Tiles role={role}>
          {offers.slice(0, room).map((offer) => (
            <ArtworkOffer
              key={offer.file}
              role={role}
              offer={offer}
              state={stateOf(slots, offer.file)}
              onPick={() => slots.offer(role, offer.file)}
            />
          ))}
        </Tiles>
      </Box>
      <More count={Math.min(PAGE, offers.length - room)} onPress={() => setRoom(room + PAGE)} />
    </Box>
  );
}

/** The pictures TMDB has for `role`, one press away from being the title's,
 * with a filter on the language of the words drawn on them. */
export function ArtworkOffers({
  role,
  choices,
  slots,
}: Readonly<{ role: OfferedRole; choices: ArtChoices; slots: Slots }>) {
  const t = useT();
  const [language, setLanguage] = useState(EVERY_LANGUAGE);
  const offers = choices.offers?.[role];
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('artwork.onTmdb')}</Section.Title>
        <Section.Actions>
          <LanguageFilter
            languages={offerLanguages(t, offers ?? [])}
            value={language}
            onValueChange={setLanguage}
          />
        </Section.Actions>
      </Section.Header>
      <OffersBody role={role} choices={choices} slots={slots} language={language} />
    </Section.Root>
  );
}

type BodyProps = Readonly<{
  role: OfferedRole;
  choices: ArtChoices;
  slots: Slots;
  language: string;
}>;

function OffersBody({ role, choices, slots, language }: BodyProps) {
  const offers = choices.offers?.[role];
  if (choices.failed || offers?.length === 0) {
    return <NothingOffered choices={choices} />;
  }
  if (!offers) {
    return <Loading role={role} />;
  }
  return <Wall key={language} role={role} offers={offersIn(offers, language)} slots={slots} />;
}
