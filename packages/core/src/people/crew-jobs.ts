import type { MessageKey, Translate } from '@kromatv/i18n';

const ROLES: ReadonlyMap<string, MessageKey> = new Map([
  ['Director', 'person.role.director'],
  ['Creator', 'person.role.creator'],
  ['Writer', 'person.role.writer'],
  ['Screenplay', 'person.role.writer'],
  ['Story', 'person.role.story'],
  ['Producer', 'person.role.producer'],
  ['Original Music Composer', 'person.role.composer'],
  ['Director of Photography', 'person.role.cinematographer'],
  ['Editor', 'person.role.editor'],
]);

const OFFERED = [
  'Writer',
  'Story',
  'Producer',
  'Original Music Composer',
  'Director of Photography',
  'Editor',
];

/** The localized label for a crew job the catalogs name, or undefined for any
 * other job. */
export function knownJobLabel(t: Translate, job: string | null | undefined): string | undefined {
  const role = ROLES.get(job ?? '');
  return role && t(role);
}

/** The localized label for a single crew job (verbatim when unknown). */
export function jobLabel(t: Translate, job: string): string {
  return knownJobLabel(t, job) ?? job;
}

/** The jobs a person writing a title's crew is offered, its directors aside,
 * named for the reader. */
export function crewJobLabels(t: Translate): string[] {
  return OFFERED.map((job) => jobLabel(t, job));
}

/** TMDB's name for a job the reader wrote in their words, or their words for a
 * job that is not one of {@link crewJobLabels}. */
export function crewJobNamed(t: Translate, label: string): string {
  const written = label.trim();
  const same = (job: string) => jobLabel(t, job).toLowerCase() === written.toLowerCase();
  return OFFERED.find(same) ?? written;
}
