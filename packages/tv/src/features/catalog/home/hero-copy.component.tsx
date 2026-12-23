import { ageRatingOf, entryMetadata, entryMetaLine, entryTitle, synopsisLead } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  styles,
  Text,
  typeSpec as textRoles,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';
import { TitleFacts } from '#tv/features/catalog/detail/title-facts.component';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';

const SYNOPSIS_BUDGET = 220;

/** The words of a hero entry: why it is there, its name, its facts on one line
 * and the start of its synopsis. */
export function HeroCopy({ slide }: Readonly<{ slide: HeroSlide }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { entry, note, badge } = slide;
  const metadata = entryMetadata(entry);
  const synopsis = synopsisLead(metadata?.overview, SYNOPSIS_BUDGET);
  return (
    <>
      <Text variant="overlineTv" style={s.note} color="accentText">
        {note ?? t('content.featured')}
      </Text>
      <Text variant="hero" style={s.title}>
        {entryTitle(entry)}
      </Text>
      <TitleFacts
        rating={metadata?.rating}
        ageRating={ageRatingOf(metadata)}
        meta={entryMetaLine(t, entry)}
        badge={badge}
        gap={12}
        mb={14}
      />
      {synopsis ? (
        <Text variant="bodyTv" maxW={720} mb={22} color="text/82">
          {synopsis}
        </Text>
      ) : null}
    </>
  );
}

const sDefinition = styles({
  note: { fontSize: textSizes.compactLabel },
  title: {
    mt: 16,
    mb: 14,
    fontSize: textRoles.heroTv.size,
    lineHeight: 79,
    fontWeight: '700',
    letterSpacing: -1.64,
  },
});
