import * as p from '@clack/prompts';
import { REVERSE_DNS_ID } from '@kromatv/registry';
import { type Answers, type Kind, slugOf } from '../scaffold/plan';
import { repoRoot } from '../scaffold/versions';
import { style } from '../style';

export interface AnswerOptions {
  dir?: string;
  id?: string;
  name?: string;
  description?: string;
  kind?: string;
  storage?: boolean;
  inRepo?: boolean;
  yes?: boolean;
}

type Described = Omit<Answers, 'inRepo'>;

const KINDS: { value: Kind; label: string; hint: string }[] = [
  {
    value: 'full',
    label: 'A page and a component',
    hint: 'a React page in the admin, a Rust component behind it',
  },
  { value: 'server', label: 'A component only', hint: 'Rust built to WebAssembly, no page' },
  { value: 'ui', label: 'A page only', hint: 'a React page over the core API' },
];

function isKind(v: string | undefined): v is Kind {
  return v === 'full' || v === 'server' || v === 'ui';
}

/** Whether the folder a module was asked for is its id, rather than a path. */
export function isBareId(dir: string): boolean {
  return !dir.includes('/') && REVERSE_DNS_ID.test(dir);
}

function idIssue(id: string): string | undefined {
  return REVERSE_DNS_ID.test(id) ? undefined : 'a reverse-DNS id, lowercase: tv.acme.notes';
}

function titleOf(id: string): string {
  const slug = slugOf(id);
  return slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll('-', ' ');
}

function isAnswered<T>(value: T): value is Exclude<T, symbol> {
  return !p.isCancel(value);
}

function answer<T>(value: T): Exclude<T, symbol> {
  if (!isAnswered(value)) {
    throw new Error('cancelled');
  }
  return value;
}

/** What the module is: what the flags say, then what the person answers, or the defaults under `yes`. */
export async function answersFor(options: AnswerOptions, cwd: string): Promise<Answers> {
  const inRepo = options.inRepo ?? repoRoot(cwd) !== null;
  const given = givenId(options);
  const described = options.yes ? unasked(options, given) : await asked(options, given);
  return { ...described, inRepo };
}

/** The id an example is copied under: the one given, else what the person
 *  answers, or the example's own under `yes`. */
export async function exampleId(options: AnswerOptions, own: string): Promise<string> {
  const given = givenId(options);
  if (given && !idIssue(given)) {
    return given;
  }
  return options.yes ? own : askId(given ?? own);
}

function givenId({ id, dir }: AnswerOptions): string | undefined {
  return id ?? (dir && isBareId(dir) ? dir : undefined);
}

function unasked(options: AnswerOptions, id: string | undefined): Described {
  if (!id) {
    throw new Error('--yes needs an id: kroma create tv.acme.notes --yes');
  }
  return {
    id,
    name: options.name ?? titleOf(id),
    description: options.description ?? '',
    kind: isKind(options.kind) ? options.kind : 'full',
    storage: options.storage ?? false,
  };
}

async function asked(options: AnswerOptions, given: string | undefined): Promise<Described> {
  p.intro(`${style.bold('KROMA')} module`);
  const id = given && !idIssue(given) ? given : await askId(given);
  const name =
    options.name ?? answer(await p.text({ message: 'Display name', initialValue: titleOf(id) }));
  const description =
    options.description ?? answer(await p.text({ message: 'One line about it', defaultValue: '' }));
  const kind = isKind(options.kind)
    ? options.kind
    : answer(await p.select<Kind>({ message: 'What is it?', options: KINDS }));
  const storage = kind !== 'ui' && (options.storage ?? (await askStorage()));
  return { id, name, description, kind, storage };
}

async function askId(given: string | undefined): Promise<string> {
  return answer(
    await p.text({
      message: 'Module id',
      placeholder: 'tv.acme.notes',
      initialValue: given,
      validate: (value = '') => idIssue(value),
    }),
  );
}

async function askStorage(): Promise<boolean> {
  return answer(
    await p.confirm({
      message: 'Does the component keep its own database?',
      initialValue: false,
    }),
  );
}
