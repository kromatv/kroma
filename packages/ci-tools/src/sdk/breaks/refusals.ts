import type { Question } from './probe';

/** Something a page could use of the released SDK and can no longer use. */
export interface Break {
  entry: string;
  /** What the package exports, or exported. */
  name: string;
  /** What stands in the way: the export itself, or the property that no longer
   *  takes what it took. A note names it. */
  about: readonly string[];
  says: string;
}

const REFUSAL = /questions\.ts\((\d+),\d+\): error TS\d+: (.*(?:\n[ \t].*)*)/g;

const PATHS = /import\("[^"]*"\)\./g;

function innermost(message: string): readonly string[] {
  const missing = /is missing the following properties from type .*': (.+)/.exec(message)?.[1];
  if (missing !== undefined) {
    return missing.replace(/,? and \d+ more\.?$/, '').split(', ');
  }
  const last = [...message.matchAll(/[Pp]roperty '([\w$]+)'/g)].at(-1)?.[1];
  return last === undefined ? [] : [last];
}

function breakOf({ entry, name, kind }: Question, message: string): Break {
  if (kind === 'gone') {
    return { entry, name, about: [name], says: 'is gone' };
  }
  const about = innermost(message);
  const reason = message.replaceAll(PATHS, '').split('\n').at(-1)?.trim() ?? '';
  return {
    entry,
    name,
    about: about.length > 0 ? about : [name],
    says: kind === 'Props' ? 'no longer taken' : reason,
  };
}

/** What the compiler refused of `questions`, read from its output, each thing
 *  once: a name that is gone says it all, and a part that is missing refuses
 *  both of its questions. */
export function breaksIn(output: string, questions: readonly Question[]): Break[] {
  const found = new Map<string, Break>();
  const gone = new Set<string>();
  for (const [, line, message = ''] of output.matchAll(REFUSAL)) {
    const question = questions[Number(line) - 2];
    if (question === undefined || gone.has(question.id)) {
      continue;
    }
    if (question.kind === 'gone') {
      gone.add(question.id);
    }
    const refused = breakOf(question, message);
    const key = [question.id, ...refused.about].join(' ');
    found.set(key, found.get(key) ?? refused);
  }
  return [...found.values()];
}
