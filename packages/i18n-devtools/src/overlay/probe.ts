import type { Vars } from '../engine/engine';
import { notifyAll, subscribe } from '../listeners';
import type { Outline } from '../live';
import { openInEditor } from '../server/editors';
import { perFrame } from './frame';
import { gradeOfNode, onThePage } from './graded-text';
import { shows } from './highlight';
import type { Grade } from './mark';
import { sightingIn, stripMarks } from './mark';
import { fileOfOrigin, type Origin, originAt, sourceOrigin } from './origin';
import { onStatusChange, shownGrade } from './review';

/** What the pointer is over, and where a card anchors to it. `key` is absent
 *  for a string that never went through a catalog: there is none. */
export interface Probe {
  readonly key: string | null;
  readonly text: string;
  readonly scope: string | null;
  readonly locale: string | null;
  readonly grade: Grade;
  readonly vars: Vars | undefined;
  readonly holes: readonly string[];
  readonly origin: Origin | null;
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly copied: boolean;
}

const listeners = new Set<() => void>();
let probe: Probe | null = null;

function announce(next: Probe | null): void {
  probe = next;
  notifyAll(listeners);
}

function nodeAt(x: number, y: number): Text | null {
  const node = document.caretPositionFromPoint?.(x, y)?.offsetNode;
  return node?.nodeType === Node.TEXT_NODE ? (node as Text) : null;
}

const UNSIGHTED = {
  key: null,
  scope: null,
  locale: null,
  vars: undefined,
  holes: [],
  origin: null,
} as const;

type Answered = Pick<Probe, 'key' | 'scope' | 'locale' | 'vars' | 'holes' | 'origin' | 'grade'>;

function answered(text: string, marked: Grade): Answered {
  const sighting = sightingIn(text);
  return sighting ? { ...sighting, grade: shownGrade(sighting) } : { ...UNSIGHTED, grade: marked };
}

function boxOf(node: Text): Pick<Probe, 'left' | 'top' | 'bottom'> {
  const range = document.createRange();
  range.selectNodeContents(node);
  const { left, top, bottom } = range.getBoundingClientRect();
  return { left, top, bottom };
}

function probeOf(node: Text, outline: Outline): Probe | null {
  const text = node.nodeValue;
  const marked = text && onThePage(node) ? gradeOfNode(text) : null;
  if (!text || !marked || !shows(outline, marked)) {
    return null;
  }
  const said = answered(text, marked);
  return {
    ...said,
    ...boxOf(node),
    text: stripMarks(text).trim(),
    origin: said.origin ?? originAt(node),
    copied: false,
  };
}

function openWritten({ origin }: Probe, editor: string | null): void {
  if (origin) {
    openInEditor(fileOfOrigin(sourceOrigin(origin)), editor);
  }
}

function copyKey(found: Probe): void {
  if (!found.key) {
    return;
  }
  void navigator.clipboard?.writeText(found.key).then(
    () => announce({ ...found, copied: true }),
    () => announce(found),
  );
}

/**
 * Name the message under the pointer while the overlay is up: alt-click copies
 * its key, alt-shift-click opens where it is written.
 *
 * The click is swallowed in the capture phase, before it reaches the app: a
 * marked string is usually inside a control, and reading its key must not also
 * press it.
 */
export function installProbe(outline: Outline, editor: string | null): () => void {
  let x = 0;
  let y = 0;
  let over: Text | null = null;

  const look = perFrame(() => {
    const node = nodeAt(x, y);
    if (node === over) {
      return;
    }
    over = node;
    announce(node ? probeOf(node, outline) : null);
  });

  const move = (event: PointerEvent) => {
    x = event.clientX;
    y = event.clientY;
    look.fire();
  };

  const away = () => {
    over = null;
    announce(null);
  };

  const click = (event: MouseEvent) => {
    const node = event.altKey ? nodeAt(event.clientX, event.clientY) : null;
    const found = node && probeOf(node, outline);
    if (!found || (!found.key && !found.origin)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.shiftKey) {
      openWritten(found, editor);
    } else {
      copyKey(found);
    }
  };

  const stopStatus = onStatusChange(() => {
    over = null;
    look.fire();
  });
  document.addEventListener('pointermove', move);
  document.addEventListener('scroll', away, true);
  document.addEventListener('click', click, true);
  return () => {
    stopStatus();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('scroll', away, true);
    document.removeEventListener('click', click, true);
    look.stop();
    away();
  };
}

export function probed(): Probe | null {
  return probe;
}

export function onProbe(listener: () => void): () => void {
  return subscribe(listeners, listener);
}
