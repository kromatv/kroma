import type { Metadata } from '@kromatv/client/media';
import { GenreChips } from '#mobile/components/detail.component';
import { ExpandableText } from '#mobile/components/ui';

/** A title's summary, then its genres, each left out where there is none. */
export function TitleAbout({ meta }: Readonly<{ meta: Metadata | null | undefined }>) {
  return (
    <>
      {meta?.overview ? <ExpandableText>{meta.overview}</ExpandableText> : null}
      <GenreChips meta={meta} />
    </>
  );
}
