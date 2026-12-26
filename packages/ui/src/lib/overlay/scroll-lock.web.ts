// More than `overflow: hidden`: the scrollbar's width comes back as padding so the page does not
// jump, and iOS Safari scrolls the document anyway, so a touch that no scroller under it can
// answer is cancelled.

import { useEffect, useState } from 'react';
import { style } from '#ui/core';
import { sharedLease } from '#ui/core/shared-lease';
import { classes } from '#ui/lib/style/classed';
import { webDocument, webWindow } from '#ui/lib/dom/dom';
import { useKitSettings } from '../kit-settings';

const NOOP = () => {};

const LOCK = style({ overflow: 'hidden' });

const ELEMENT_NODE = 1;

const PASSIVE = { passive: true } as const;
const ACTIVE = { passive: false } as const;

/** One document host shares this lease across all overlays in its tree. */
export function createScrollLock() {
  return { hold: sharedLease(lockPage) };
}

/** Freeze the host page until the last overlay releases its lease. */
export function useScrollLock(locked: boolean): void {
  const { scrollLock: provided } = useKitSettings();
  const [owned] = useState(createScrollLock);
  const lock = provided ?? owned;
  useEffect(() => (locked ? lock.hold() : undefined), [locked, lock]);
}

function lockPage(): () => void {
  const doc = webDocument();
  const win = webWindow();
  if (!doc || !win) {
    return NOOP;
  }
  const root = doc.documentElement;
  const { body } = doc;
  // Both: the root's overflow wins unless it is `visible`.
  const lock = String(classes(LOCK));
  // A shell's own inline overflow would beat the class, so it is put aside for the lock's
  // duration.
  const held = { root: root.style.overflow, body: body.style.overflow };
  const padding = body.style.paddingRight;
  const gap = win.innerWidth - root.clientWidth;
  root.style.overflow = '';
  body.style.overflow = '';
  root.classList.add(lock);
  body.classList.add(lock);
  if (gap > 0) {
    const own = Number.parseFloat(win.getComputedStyle(body).paddingRight) || 0;
    body.style.paddingRight = `${own + gap}px`;
  }
  const unguard = guardTouch(doc, win);
  return () => {
    unguard();
    root.classList.remove(lock);
    body.classList.remove(lock);
    root.style.overflow = held.root;
    body.style.overflow = held.body;
    body.style.paddingRight = padding;
  };
}

function guardTouch(doc: Document, win: Window): () => void {
  let from = 0;
  const start = (event: TouchEvent) => {
    from = event.touches[0]?.clientY ?? 0;
  };
  const move = (event: TouchEvent) => {
    // Two fingers are a zoom, and an event already committed cannot be cancelled.
    if (event.touches.length > 1 || !event.cancelable) {
      return;
    }
    const asked = from - (event.touches[0]?.clientY ?? 0);
    if (!scrollerUnder(event.target, asked, win)) {
      event.preventDefault();
    }
  };
  doc.addEventListener('touchstart', start, PASSIVE);
  doc.addEventListener('touchmove', move, ACTIVE);
  return () => {
    doc.removeEventListener('touchstart', start);
    doc.removeEventListener('touchmove', move);
  };
}

// `asked` is how far the content was told to travel, downwards when positive.
function scrollerUnder(target: EventTarget | null, asked: number, win: Window): boolean {
  let node = asElement(target);
  while (node) {
    if (canScroll(node, asked, win)) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

// By node type: `instanceof Element` compares with this document's constructor, and a touch on the
// document is no element.
function asElement(target: EventTarget | null): Element | null {
  const node = target as Node | null;
  return node?.nodeType === ELEMENT_NODE ? (node as Element) : null;
}

function canScroll(node: Element, asked: number, win: Window): boolean {
  const room = node.scrollHeight - node.clientHeight;
  if (room <= 0) {
    return false;
  }
  const overflow = win.getComputedStyle(node).overflowY;
  if (overflow !== 'auto' && overflow !== 'scroll') {
    return false;
  }
  return asked > 0 ? node.scrollTop < room : node.scrollTop > 0;
}
