import type { CrewCredit } from '@kromatv/client/media';
import { crewJobNamed, directorsOf, jobLabel } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import {
  type CreditsDraft,
  creditsDraftOf,
  creditsOf,
} from '#web/features/catalog/title-info/title-credits-draft';
import type { TitleShown } from '#web/features/catalog/title-info/title-shown';

type Crew = Readonly<{
  written: readonly CrewCredit[] | null;
  shown: TitleShown['crew'];
}>;

/** The rows for the crew that was `written`, or for the one the page shows
 * when nothing was, its directors aside, each job named for the reader. */
export function crewDraftOf(t: Translate, { written, shown }: Crew): CreditsDraft {
  const directors: readonly unknown[] = directorsOf(shown);
  const onPage = shown
    .filter((member) => !directors.includes(member))
    .map(({ name, job, profileUrl }) => ({ name, character: jobLabel(t, job), profileUrl }));
  const listed = written?.map(({ name, job }) => ({ name, role: jobLabel(t, job) })) ?? null;
  return creditsDraftOf(listed, onPage);
}

/** The crew a form asks for, each job under the name TMDB gives it when it has
 * one. Null where the title follows the `.nfo` file or the provider. */
export function crewOf(t: Translate, draft: CreditsDraft): CrewCredit[] | null {
  const people = creditsOf(draft);
  return people?.map(({ name, role }) => ({ name, job: crewJobNamed(t, role ?? '') })) ?? null;
}
