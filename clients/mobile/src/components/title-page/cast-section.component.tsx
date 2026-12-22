import type { CastMember } from '@kromatv/client/media';
import { Box } from '@kromatv/ui/kit';
import { CastRail } from '#mobile/components/detail.component';
import { SectionTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

/** A title's cast under its heading, or nothing where nobody is credited. */
export function CastSection({ cast, mt }: Readonly<{ cast: CastMember[]; mt?: number }>) {
  const t = useT();
  if (cast.length === 0) {
    return null;
  }
  return (
    <Box mt={mt}>
      <SectionTitle>{t('content.cast')}</SectionTitle>
      <CastRail cast={cast} />
    </Box>
  );
}
