import { webDocument } from '@kromatv/ui/kit';

/**
 * Clears the page's background so a native video plane behind it (AVPlay)
 * shows through, and hands back the undo.
 *
 * Written as inline declarations rather than as a rule, because they have to
 * outrank the ground a shell's own stylesheet paints.
 */
export function revealNativeSurface(): () => void {
  const doc = webDocument();
  if (!doc) {
    return () => {};
  }
  const chain = [doc.documentElement, doc.body, doc.getElementById('root')];
  const undo = chain
    .filter((el): el is HTMLElement => el !== null)
    .map((el) => {
      const before = el.style.background;
      el.style.background = 'transparent';
      return () => {
        el.style.background = before;
      };
    });
  return () => {
    for (const restore of undo) {
      restore();
    }
  };
}
