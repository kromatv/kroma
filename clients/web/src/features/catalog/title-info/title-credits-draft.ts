import { type Actor, TITLE_EDIT_LIMITS } from '@kromatv/client/media';

/** One person of the cast or the crew as a form holds them, with the part they
 * play or their job, under a key that stays theirs while the rows around them
 * come and go. */
export interface CreditRow {
  key: string;
  name: string;
  role: string;
  photo: string | null;
}

/** The cast or the crew as a form holds it. `shown` stays true while the rows
 * are the people the page shows and nothing was changed, which saving leaves
 * to the provider; `added` counts the rows added, so each gets a key of its
 * own. */
export interface CreditsDraft {
  rows: readonly CreditRow[];
  shown: boolean;
  added: number;
}

type Credited = Readonly<{ name: string; character?: string | null; profileUrl?: string | null }>;

type Listed = Readonly<{ name: string; role?: string | null; photo?: string | null }>;

const rowOf = (key: string, person: Listed): CreditRow => ({
  key,
  name: person.name,
  role: person.role ?? '',
  photo: person.photo ?? null,
});

const photoOf = (shown: readonly Credited[], name: string) =>
  shown.find((member) => member.name === name)?.profileUrl;

function listedOf(written: readonly Actor[] | null, shown: readonly Credited[]): Listed[] {
  if (written === null) {
    return shown.map((member) => ({
      name: member.name,
      role: member.character,
      photo: member.profileUrl,
    }));
  }
  return written.map((person) => ({ ...person, photo: photoOf(shown, person.name) }));
}

/** The rows for the people `written`, or for those the page shows when nothing
 * was, each with the photo the page shows for that name. */
export function creditsDraftOf(
  written: readonly Actor[] | null,
  shown: readonly Credited[],
): CreditsDraft {
  return {
    rows: listedOf(written, shown).map((person, at) => rowOf(`listed-${at}`, person)),
    shown: written === null,
    added: 0,
  };
}

/** The draft with an empty row at its end. */
export function withPerson(draft: CreditsDraft): CreditsDraft {
  const added = draft.added + 1;
  return { rows: [...draft.rows, rowOf(`added-${added}`, { name: '' })], shown: false, added };
}

/** The draft without the row under `key`. */
export function withoutPerson(draft: CreditsDraft, key: string): CreditsDraft {
  return { ...draft, rows: draft.rows.filter((row) => row.key !== key), shown: false };
}

const fit = (text: string | undefined, max: number) => text?.slice(0, max);

/** The draft with the row under `key` holding `change`, each text cut to what
 * the server keeps. */
export function withRow(
  draft: CreditsDraft,
  key: string,
  change: Readonly<Partial<Pick<CreditRow, 'name' | 'role' | 'photo'>>>,
): CreditsDraft {
  const name = fit(change.name, TITLE_EDIT_LIMITS.person);
  const role = fit(change.role, TITLE_EDIT_LIMITS.role);
  const changed = (row: CreditRow) => ({
    ...row,
    name: name ?? row.name,
    role: role ?? row.role,
    photo: change.photo === undefined ? row.photo : change.photo,
  });
  const rows = draft.rows.map((row) => (row.key === key ? changed(row) : row));
  return { ...draft, rows, shown: false };
}

/** The people a form asks for, each row without a name left out. Null while
 * they are still those the page shows, or while there is nobody, so the title
 * follows the `.nfo` file or the provider. */
export function creditsOf(draft: CreditsDraft): Actor[] | null {
  if (draft.shown) {
    return null;
  }
  const people = draft.rows
    .map((row) => ({ name: row.name.trim(), role: row.role.trim() || null }))
    .filter((person) => person.name !== '');
  return people.length > 0 ? people : null;
}
