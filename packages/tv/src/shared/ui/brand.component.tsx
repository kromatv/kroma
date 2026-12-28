import { Logo } from '@kromatv/ui/kit';

/** The KROMA brand lockup: the wordmark with the chromatic-wheel O, or the
 * KROMA Kids lockup with `kids`. `size` keeps its historical meaning (rough
 * lockup height) and maps onto the shared Logo's lockup height (= wheel
 * diameter). */
export function KromaMark({
  size = 30,
  kids = false,
}: Readonly<{ size?: number; kids?: boolean }>) {
  return <Logo size={Math.round(size * 0.82)} kids={kids} />;
}

/** The lockup's size on the gate: the sign-in screens are read across a room
 * with nothing else on them, so the mark is the one thing that must carry at
 * that distance. Stated once here rather than as a different number on each of
 * the six screens, which is how they drifted between 32 and 40 in the first
 * place. The browse chrome keeps its own smaller mark - there it sits in a
 * navigation bar, not alone on a title card. */
export const GATE_MARK = 56;
