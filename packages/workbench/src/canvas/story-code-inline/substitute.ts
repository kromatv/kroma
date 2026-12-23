import type { Args } from '../../story/derive';
import { conditional } from './conditional';
import { type Hole, holeAt } from './hole';
import { leansOn } from './leans-on';
import { asAttribute, asChild, attributes } from './literal';

interface Call {
  names: readonly string[];
  bag: string | null;
  args: Args;
}

interface Pass {
  text: string;
  whole: boolean;
}

const NOTHING = new Set(['null', 'undefined']);

const written = (text: string | null): Pass | null =>
  text === null ? null : { text, whole: true };

// `{flag ? <Thing /> : null}` is the one conditional a story writes, and the
// canvas has already decided which way it went.
function branch(expression: string, call: Call): Pass | null {
  const choice = conditional(expression);
  if (!choice || !call.names.includes(choice.name)) {
    return null;
  }
  const taken = (call.args[choice.name] ? choice.whenTrue : choice.whenFalse).trim();
  return substitute(NOTHING.has(taken) ? '' : taken, call);
}

function resolve({ expression, attribute }: Hole, call: Call): Pass | null {
  if (call.bag && expression === `...${call.bag}`) {
    return written(attributes(call.args));
  }
  if (call.names.includes(expression)) {
    const value = call.args[expression];
    return written(attribute ? asAttribute(value) : asChild(value));
  }
  return branch(expression, call);
}

function fill(hole: Hole, call: Call): Pass {
  const names = call.bag ? [...call.names, call.bag] : call.names;
  return resolve(hole, call) ?? { text: hole.source, whole: !leansOn(hole.expression, names) };
}

/** `text` with every `{...}` that names a parameter replaced by the value the
 * call gave it. One this cannot write back is left as the author wrote it. */
function substitute(text: string, call: Call): Pass {
  const open = text.indexOf('{');
  if (open < 0) {
    return { text, whole: true };
  }
  const hole = holeAt(text, open);
  if (!hole) {
    return { text, whole: false };
  }
  const filled = fill(hole, call);
  const rest = substitute(text.slice(hole.end), call);
  return {
    text: text.slice(0, open) + filled.text + rest.text,
    whole: filled.whole && rest.whole,
  };
}

export type { Pass };
export { substitute };
