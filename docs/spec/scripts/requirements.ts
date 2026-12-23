import { sep } from 'node:path';
import type { Chapter } from './chapters.ts';
import { Prefixes } from './prefixes.ts';
import {
  type RequirementLine,
  requirementLines,
  type Status,
  statement,
} from './requirement-line.ts';

export interface Requirement {
  id: string;
  domain: string;
  space: string;
  number: number;
  status: Status;
  text: string;
  file: string;
  line: number;
}

class Ledger {
  readonly #prefixes = new Prefixes();
  readonly #seen = new Map<string, string>();

  read({ path, space }: Chapter, found: RequirementLine): Requirement | string {
    const { prefix, digits, line } = found;
    const refused = this.#prefixes.refusal(space, prefix);
    const said = refused ?? statement(found);
    if (typeof said === 'string') {
      return said;
    }
    const number = Number(digits);
    const id = `${prefix}-${number}`;
    const first = this.#seen.get(id);
    if (first !== undefined) {
      return `duplicate requirement ${id} (first at ${first})`;
    }
    this.#seen.set(id, `${path}:${line}`);
    const file = `docs/spec/${path.split(sep).join('/')}`;
    return { id, domain: prefix, space, number, ...said, file, line };
  }
}

/** Every requirement of the chapters, and why each unreadable line is one. */
export function collect(chapters: readonly Chapter[]): { reqs: Requirement[]; errors: string[] } {
  const ledger = new Ledger();
  const reqs: Requirement[] = [];
  const errors: string[] = [];
  for (const chapter of chapters) {
    for (const found of requirementLines(chapter.lines)) {
      const read = ledger.read(chapter, found);
      if (typeof read === 'string') {
        errors.push(`${chapter.path}:${found.line}: ${read}`);
      } else {
        reqs.push(read);
      }
    }
  }
  reqs.sort((a, b) => a.space.localeCompare(b.space) || a.number - b.number);
  return { reqs, errors };
}
