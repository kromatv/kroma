// A scene is a function only so the controls reach it, so it is shown as its JSX with the args
// written in. What this cannot read stays as the author wrote it.

import { head } from './story-code-inline/head';
import { matching } from './story-code-inline/matching';
import { type Pass, substitute } from './story-code-inline/substitute';

function body(rest: string): string | null {
  const text = rest.trim();
  if (text.startsWith('{')) {
    return null;
  }
  if (!text.startsWith('(')) {
    return text;
  }
  const close = matching(text, 0, '(');
  return close === text.length - 1 ? dedent(text.slice(1, close)) : text;
}

function dedent(text: string): string {
  const lines = text.replace(/^\n/, '').trimEnd().split('\n');
  const indents = lines
    .filter((line) => line.trim())
    .map((line) => line.length - line.trimStart().length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return lines.map((line) => line.slice(cut)).join('\n');
}

/**
 * The code to show for a scene, given the args the canvas drew it with: the
 * arrow the story format requires is removed and its parameters written in.
 * Source this cannot account for is returned unchanged.
 */
function inlineArgs(code: string | undefined, args: Record<string, unknown>): string | null {
  return unwrap(code, args)?.text ?? null;
}

/**
 * The same, but only when there was a function AND every parameter was written
 * back. Markup that took no args cannot follow a control, and a render spreading
 * a bag this cannot account for would name things that are not there; both are
 * better shown as a generated call site.
 */
function fullyInlined(code: string | undefined, args: Record<string, unknown>): string | null {
  const done = unwrap(code, args);
  return done?.whole ? done.text : null;
}

function unwrap(code: string | undefined, args: Record<string, unknown>): Pass | null {
  if (!code) {
    return null;
  }
  const at = head(code);
  if (!at) {
    return { text: code, whole: false };
  }
  const inner = body(code.slice(at.end));
  if (inner === null) {
    return { text: code, whole: false };
  }
  if (!at.names.length && !at.bag) {
    return { text: inner, whole: at.empty };
  }
  const done = substitute(inner, { names: at.names, bag: at.bag, args });
  return { text: tidy(inner, done.text), whole: done.whole };
}

// Only the lines a resolved conditional left empty: a blank line of the author's stays.
function tidy(before: string, after: string): string {
  const was = before.split('\n');
  const now = after.split('\n');
  if (was.length !== now.length) {
    return after;
  }
  return now.filter((line, at) => line.trim() || !was[at]?.trim()).join('\n');
}

export { fullyInlined, inlineArgs };
