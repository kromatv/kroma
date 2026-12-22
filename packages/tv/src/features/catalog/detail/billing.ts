import type { CastMember, CrewMember, Season, ShowDetail } from '@kromatv/client/media';
import { directorsOf, jobLabel } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

const MAX_FACES = 16;

/** One person a title page credits, and what they did on it. */
export interface Face {
  name: string;
  role: string | null | undefined;
  profileUrl: string | null | undefined;
}

/** Who a title page credits, in the order it names them. */
export interface Credits {
  cast?: readonly CastMember[] | null;
  crew?: readonly CrewMember[] | null;
}

/** Who made the title, then who is in it: the directors (a show's creators)
 * lead, and one who also acts in it is named once. */
export function billing(t: Translate, { cast, crew }: Credits): Face[] {
  const authors = directorsOf(crew).map(({ name, job, profileUrl }) => ({
    name,
    role: jobLabel(t, job),
    profileUrl,
  }));
  const named = new Set(authors.map((author) => author.name));
  const acting = (cast ?? [])
    .filter((person) => !named.has(person.name))
    .map(({ name, character, profileUrl }) => ({ name, role: character, profileUrl }));
  return [...authors, ...acting].slice(0, MAX_FACES);
}

/** The credits of a series page: who plays in the season on screen where the
 * server knows it, else in the whole series, and who made the series. */
export function creditsOnScreen({
  detail,
  season,
}: {
  detail: ShowDetail | null;
  season: Season | null;
}): Credits {
  const whole = detail?.show.metadata;
  return { cast: season?.cast?.length ? season.cast : whole?.cast, crew: whole?.crew };
}
