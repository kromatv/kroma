import type { CastMember, CrewMember } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { jobLabel } from './crew-jobs';
import { directorsOf } from './people';

/** The people a title's metadata names: who plays in it and who made it. */
export interface TitleCredits {
  cast?: readonly CastMember[] | null;
  crew?: readonly CrewMember[] | null;
}

/** One person a title page names, and everything they did on it. */
export interface BilledPerson {
  name: string;
  role: string;
  /** Whether playing in it is all they did, so `role` is a character. */
  acts: boolean;
  profileUrl: string | null;
  tmdbId: number | null;
}

/** The two lines a credit is written on: the character over who plays it, or the name of who made
 *  the title over what they did. */
export const creditWords = ({ name, role, acts }: BilledPerson) =>
  acts && role ? { first: role, second: name } : { first: name, second: role };

const acting = ({ name, character, profileUrl, tmdbId }: CastMember): BilledPerson => ({
  name,
  role: character ?? '',
  acts: true,
  profileUrl: profileUrl ?? null,
  tmdbId: tmdbId ?? null,
});

const making =
  (t: Translate) =>
  ({ name, job, profileUrl, tmdbId }: CrewMember): BilledPerson => ({
    name,
    role: jobLabel(t, job),
    acts: false,
    profileUrl: profileUrl ?? null,
    tmdbId: tmdbId ?? null,
  });

function rolesOf(people: readonly BilledPerson[]): string {
  return [...new Set(people.map((person) => person.role))].filter(Boolean).join(' · ');
}

function eachOnce(people: readonly BilledPerson[]): BilledPerson[] {
  const byName = new Map<string, BilledPerson[]>();
  for (const person of people) {
    byName.set(person.name, [...(byName.get(person.name) ?? []), person]);
  }
  return [...byName].map(([name, credits]) => ({
    name,
    role: rolesOf(credits),
    acts: credits.every((credit) => credit.acts),
    profileUrl: credits.find((credit) => credit.profileUrl)?.profileUrl ?? null,
    tmdbId: credits.find((credit) => credit.tmdbId !== null)?.tmdbId ?? null,
  }));
}

/** Who a title page names, each person once with everything they did: the
 * directors (a show's creators), who plays in it, then the rest of the crew.
 * Past `most` people, the last actors make room for the crew. */
export function billing(
  t: Translate,
  { cast, crew }: TitleCredits,
  most = Number.POSITIVE_INFINITY,
): BilledPerson[] {
  const directors = directorsOf(crew);
  const others = (crew ?? []).filter((member) => !directors.includes(member));
  const makers = eachOnce([...directors, ...others].map(making(t))).length;
  const actors = (cast ?? []).slice(0, Math.max(most - makers, 0));
  const named = [...directors.map(making(t)), ...actors.map(acting), ...others.map(making(t))];
  return eachOnce(named).slice(0, most);
}
