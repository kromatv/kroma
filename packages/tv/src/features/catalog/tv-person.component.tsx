import { roleLabels } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, useFocusNav } from '@kromatv/ui/kit';
import { useClient, useNav, useParams } from '#tv/shared/navigation/router';
import { personBody } from '#tv/features/catalog/person/person-body';
import { PersonHeader } from '#tv/features/catalog/person/person-header.component';
import { PersonTitles } from '#tv/features/catalog/person/person-titles.component';
import { usePersonCards } from '#tv/features/catalog/person/use-person-cards.hook';
import { usePersonCredits } from '#tv/features/catalog/person/use-person-credits.hook';
import { usePersonDetail } from '#tv/features/catalog/person/use-person-detail.hook';
import { usePersonElsewhere } from '#tv/features/catalog/person/use-person-elsewhere.hook';
import { useTitleMenu } from '#tv/features/catalog/title-menu.hook';

/** Everything one cast/crew person is credited in, as the server ranks it
 * (best-known first); the biography comes from the metadata provider and lands
 * a moment later. */
export function TvPerson() {
  const { name } = useParams('person');
  const credits = usePersonCredits(name);
  const client = useClient();
  const t = useT();
  const nav = useNav();
  const titleMenu = useTitleMenu(nav.back);
  const { cards, involvement } = usePersonCards(credits.titles, name, titleMenu.open);
  const { detail, credits: provided } = usePersonDetail(name);
  const elsewhere = usePersonElsewhere(provided, credits.titles);
  const body = personBody(cards, elsewhere);
  useFocusNav({ onBack: titleMenu.onBack, resetKey: `${name}/${credits.attempt}/${body}` });

  // The provider's portrait is the better one; the credit's photo is the instant
  // one.
  const photo = client.media.artwork.resolve(
    detail?.profileUrl ?? involvement.profileUrl,
    PORTRAIT_W,
  );

  return (
    <Box fill bg="bg" overflow="hidden">
      <PersonHeader
        name={detail?.name ?? name}
        roles={roleLabels(t, involvement)}
        photo={photo}
        titleCount={cards?.length ?? null}
        detail={detail}
      />

      <PersonTitles cards={cards} elsewhere={elsewhere} credits={credits} />
      {titleMenu.menu}
    </Box>
  );
}

const PORTRAIT_W = 220;
