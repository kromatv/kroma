import { billing, type TitleCredits } from '@kromatv/core';
import { Box } from '@kromatv/ui/kit';
import { CastRail } from '#mobile/components/detail.component';
import { SectionTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

const MOST_FACES = 18;

/** Who made a title and who plays in it under their heading, or nothing where
 *  nobody is credited. */
export function CastSection({ cast, crew, mt }: Readonly<TitleCredits & { mt?: number }>) {
  const t = useT();
  const people = billing(t, { cast, crew }, MOST_FACES);
  if (people.length === 0) {
    return null;
  }
  return (
    <Box mt={mt}>
      <SectionTitle>{t('content.cast')}</SectionTitle>
      <CastRail people={people} />
    </Box>
  );
}
