import { type Grade, markIn, sightingIn } from './mark';
import { reviewing, shownGrade } from './review';

/**
 * What a subtree wears to say it is a developer tool rather than the product,
 * valued with which tool it is.
 *
 * The overlay grades the strings the product draws, and a tool mounted beside
 * it has none to grade. Whoever mounts one marks it - this panel does, and a
 * shell does for anything it brings along - so that nothing here carries a list
 * of tools it has heard of, which only ever grows and never in the package that
 * would know.
 */
export const DEVTOOL = 'data-kroma-devtool';

let TOOLS = `[${DEVTOOL}]`;

/** Also treat anything `selectors` matches as a tool. For an overlay that
 *  cannot carry the attribute itself, named by the shell that mounts it. */
export function ignoreTools(selectors: readonly string[]): void {
  TOOLS = [`[${DEVTOOL}]`, ...selectors].join(',');
}
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
const WORDS = /[\p{L}\p{N}]/u;

/**
 * How one text node is graded, or `null` for a node nobody translates:
 * whitespace, or the punctuation a layout writes between two messages.
 *
 * Per node rather than per element: one element routinely draws several
 * messages with the layout's own punctuation between them, and punctuation is
 * nobody's translation.
 */
export function gradeOfNode(text: string): Grade | null {
  const marked = markIn(text);
  if (marked !== 'catalog' || !reviewing()) {
    return marked ?? (WORDS.test(text) ? 'raw' : null);
  }
  const sighting = sightingIn(text);
  return sighting ? shownGrade(sighting) : marked;
}

/** Whether `node` is drawn by the page rather than by a tool watching it. */
export function onThePage(node: Node): boolean {
  const parent = node.parentElement;
  return !!parent && !SKIP.has(parent.tagName) && !parent.closest(TOOLS);
}

/**
 * Hand every graded text node the page is drawing to `take`, whatever its
 * grade: which of them a mode shows is the caller's to decide.
 *
 * The walk sees elements as well as text so that a tool's whole subtree is
 * rejected at its root, which costs one test per element rather than one per
 * text node climbing back to `<html>`.
 */
export function walkGraded(take: (grade: Grade, node: Text) => void): void {
  const walk = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) => {
      if (node instanceof Text) {
        return node.data ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
      return node instanceof Element && (SKIP.has(node.tagName) || node.matches(TOOLS))
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_SKIP;
    },
  );
  for (let node = walk.nextNode(); node instanceof Text; node = walk.nextNode()) {
    const grade = gradeOfNode(node.data);
    if (grade) {
      take(grade, node);
    }
  }
}
