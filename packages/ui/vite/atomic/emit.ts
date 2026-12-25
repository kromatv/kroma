import { MagicString } from 'magic-string';
import type { RuleEntry } from '#ui/core/atomic';
import { type BoundRead, writeBindings } from '../bind/bind.ts';
import type { BoxLeaf } from './box-props.ts';
import type { CompiledRule } from './compile.ts';
import type { CompiledLeaf } from './declaration.ts';
import type { Rewrite } from './rewrite.ts';

const RUNTIME = '#ui/core/atomic';

const HELPER = '__kromaStatic';

const INJECT = '__kromaInject';

const BOX = '__kromaBox';

const json = (value: unknown) => JSON.stringify(value);

function statesCode(states: CompiledLeaf['states']): string {
  if (!states) {
    return '';
  }
  const coats = Object.entries(states).map(
    ([name, coat]) => `${json(name)}:${HELPER}(${json(coat)})`,
  );
  return `,{${coats.join(',')}}`;
}

const leafCode = ({ values, states }: CompiledLeaf) =>
  `${HELPER}(${json(values)}${statesCode(states)})`;

function wearLayout(s: MagicString, box: BoxLeaf, name: string): string {
  for (const attribute of box.shorthand) {
    s.remove(attribute.start, attribute.end);
  }
  if (box.style) {
    s.prependLeft(box.style.start, `[${name}, `);
    s.appendRight(box.style.end, ']');
  } else {
    s.appendLeft(box.nameEnd, ` style={${name}}`);
  }
  return `\nconst ${name} = ${leafCode(box.leaf)};`;
}

function injection(rules: readonly CompiledRule[]): string {
  const groups = new Map(rules.map((rule) => [rule.css, rule.group]));
  const entries: RuleEntry[] = [...groups].map(([css, group]) => [group, css]);
  return `${INJECT}(${json(entries)});`;
}

export interface EmittedModule {
  readonly code: string;
  readonly map: ReturnType<MagicString['generateMap']>;
  readonly rules: readonly CompiledRule[];
}

export interface EmitInput {
  code: string;
  file: string;
  /** Inject the rules at module load, for a dev server that writes no sheet. */
  inject: boolean;
}

function writeLeaves(s: MagicString, rewrite: Rewrite, { inject }: EmitInput): string {
  for (const { node, leaf } of rewrite.edits) {
    s.overwrite(node.start, node.end, leafCode(leaf));
  }
  const hoisted = rewrite.boxes.map((box, at) => wearLayout(s, box, `${BOX}${at}`)).join('');
  const names = [`staticStyle as ${HELPER}`, ...(inject ? [`injectRules as ${INJECT}`] : [])];
  const injected = inject ? injection(rulesOf(rewrite)) : '';
  return `import { ${names.join(', ')} } from '${RUNTIME}';${hoisted}${injected}\n`;
}

const rulesOf = (rewrite: Rewrite) =>
  [...rewrite.edits, ...rewrite.boxes].flatMap(({ leaf }) => leaf.rules);

/** Writes the compiled leaves over the declarations they came from, and the
 *  hooks that bind the ones the build left to the runtime. */
export function emitModule(
  input: EmitInput,
  rewrite: Rewrite,
  bound: readonly BoundRead[],
): EmittedModule {
  const { code, file } = input;
  const s = new MagicString(code);
  const leaves = rewrite.isEmpty ? '' : writeLeaves(s, rewrite, input);
  s.prepend(`${writeBindings(s, bound, file)}${leaves}`);
  return {
    code: s.toString(),
    map: s.generateMap({ hires: true, source: file, includeContent: false }),
    rules: rulesOf(rewrite),
  };
}
