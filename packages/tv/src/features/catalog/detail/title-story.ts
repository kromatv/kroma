import type { Metadata } from '@kromatv/client/media';
import { ageRatingOf } from '@kromatv/core';

/** What a title page's header takes from the metadata of the title it is on. */
export function titleStory(metadata: Metadata | null | undefined) {
  return {
    rating: metadata?.rating,
    ageRating: ageRatingOf(metadata),
    overview: metadata?.overview,
  };
}
