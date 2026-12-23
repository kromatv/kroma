function scrollerAt(scroller: Element): () => void {
  const { scrollTop, scrollLeft } = scroller;
  return () => {
    if (scroller.scrollTop !== scrollTop) {
      scroller.scrollTop = scrollTop;
    }
    if (scroller.scrollLeft !== scrollLeft) {
      scroller.scrollLeft = scrollLeft;
    }
  };
}

function windowAt(view: Window): () => void {
  const { scrollX, scrollY } = view;
  return () => {
    if (view.scrollX !== scrollX || view.scrollY !== scrollY) {
      view.scrollTo(scrollX, scrollY);
    }
  };
}

/** Focuses `element` on an engine that scrolls to whatever takes the focus, and
 *  puts back what moved. */
export function focusInPlace(element: HTMLElement): void {
  const putBack: (() => void)[] = [];
  for (let at = element.parentElement; at; at = at.parentElement) {
    putBack.push(scrollerAt(at));
  }
  const view = element.ownerDocument.defaultView;
  if (view) {
    putBack.push(windowAt(view));
  }
  element.focus();
  for (const restore of putBack) {
    restore();
  }
}

/** Whether the engine reads `preventScroll`, so a focus it is given moves nothing. */
export function readsPreventScroll(document: Document): boolean {
  let asked = false;
  document.createElement('div').focus({
    get preventScroll() {
      asked = true;
      return true;
    },
  });
  return asked;
}
