import type { Outline } from '../live';
import { perFrame } from './frame';
import { onThePage, walkGraded } from './graded-text';
import type { Grade } from './mark';
import { onStatusChange } from './review';

const NAME = 'kroma-i18n';

/** The colour each grade is marked in, for the panel's legend. */
export const GRADE_PAINT = {
  missing: 'rgb(255 92 92)',
  vars: 'rgb(198 128 255)',
  raw: 'rgb(122 162 255)',
  fallback: 'rgb(255 186 68)',
  catalog: 'rgb(72 208 140)',
  outdated: 'rgb(64 200 224)',
  unreviewed: 'rgb(255 122 196)',
} as const satisfies Record<Grade, string>;

const ALPHA: Record<Grade, number> = {
  missing: 0.28,
  vars: 0.28,
  raw: 0.2,
  fallback: 0.22,
  catalog: 0.14,
  outdated: 0.24,
  unreviewed: 0.22,
};

const GRADES = Object.keys(GRADE_PAINT) as Grade[];

const CSS_RULES = GRADES.map((grade) => {
  const paint = GRADE_PAINT[grade];
  const wash = paint.replace(')', ` / ${ALPHA[grade]})`);
  return `::highlight(${NAME}-${grade}){background-color:${wash};text-decoration:underline;text-decoration-style:wavy;text-decoration-color:${paint};text-underline-offset:2px}`;
}).join('\n');

/** Whether `outline` marks a string of this grade. */
export function shows(outline: Outline, grade: Grade): boolean {
  return outline === 'all' || grade !== 'catalog';
}

// Added once: a stylesheet dirties the style of the whole document, and the rules match nothing
// until a name is registered.
let rules: HTMLStyleElement | null = null;

function installRules(): void {
  if (rules?.isConnected) {
    return;
  }
  rules = document.createElement('style');
  rules.textContent = CSS_RULES;
  document.head.append(rules);
}

type Marks = ReadonlyMap<Grade, Highlight>;

function register(registry: HighlightRegistry): Marks {
  const marks = new Map(GRADES.map((grade) => [grade, new Highlight()]));
  for (const [grade, highlight] of marks) {
    registry.set(`${NAME}-${grade}`, highlight);
  }
  return marks;
}

function rangeOver(node: Text): StaticRange {
  return new StaticRange({
    startContainer: node,
    startOffset: 0,
    endContainer: node,
    endOffset: node.length,
  });
}

// An engine that repaints through the dev server marks its first string a round trip later, so
// nothing is called uncatalogued before one mark is seen.
function markPage(marks: Marks, outline: Outline): void {
  const found: Array<[Grade, Text]> = [];
  walkGraded((grade, node) => found.push([grade, node]));
  if (found.every(([grade]) => grade === 'raw')) {
    return;
  }
  for (const highlight of marks.values()) {
    highlight.clear();
  }
  for (const [grade, node] of found) {
    if (shows(outline, grade)) {
      marks.get(grade)?.add(rangeOver(node));
    }
  }
}

/**
 * Mark the strings on the page in the colour of what answered each, so a
 * translation that is missing - or a sentence that was never a key at all - is
 * visible where it is drawn rather than in a list somewhere else. `problems`
 * leaves the strings that are already right alone.
 *
 * Each message is marked on its own, through the browser's highlight registry:
 * one element routinely draws several, and nothing of the page's own DOM is
 * touched to say so. Returns a disposer that takes the page back.
 */
export function installHighlight(outline: Outline): () => void {
  const registry = CSS.highlights;
  if (!registry) {
    return () => {};
  }
  installRules();
  const marks = register(registry);
  const repaint = perFrame(() => markPage(marks, outline));
  const observer = new MutationObserver((records) => {
    if (records.some((record) => onThePage(record.target))) {
      repaint.fire();
    }
  });
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  const stopStatus = onStatusChange(repaint.fire);
  markPage(marks, outline);
  return () => {
    stopStatus();
    observer.disconnect();
    repaint.stop();
    for (const grade of marks.keys()) {
      registry.delete(`${NAME}-${grade}`);
    }
  };
}
