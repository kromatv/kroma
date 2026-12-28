import { useEffect, useEffectEvent } from 'react';
import { drawingOf } from '../../design/drawing';
import { withGlyph } from '../../design/with-glyph';
import type { Studio } from './studio.hook';

const ENTRY = 'input, textarea, [contenteditable="true"]';

const inEntry = ({ target }: Event) => target instanceof Element && target.closest(ENTRY) !== null;

function pasted(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain') ?? '';
  try {
    return text.includes('<svg') ? drawingOf(text, 'pasted.svg') : null;
  } catch {
    return null;
  }
}

/** Command+Z and Shift+Command+Z, Ctrl elsewhere, and an SVG pasted anywhere on
 *  the page but in a field. */
export function usePageKeys({ undo, redo, change }: Pick<Studio, 'undo' | 'redo' | 'change'>) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const undoes = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z';
    if (undoes && !inEntry(event)) {
      event.preventDefault();
      (event.shiftKey ? redo : undo)?.();
    }
  });
  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    const drawing = inEntry(event) ? null : pasted(event);
    if (drawing) {
      change((now) => withGlyph(now, drawing));
    }
  });
  useEffect(() => {
    const [key, paste] = [
      (event: KeyboardEvent) => onKey(event),
      (event: ClipboardEvent) => onPaste(event),
    ];
    window.addEventListener('keydown', key);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('paste', paste);
    };
  }, []);
}
