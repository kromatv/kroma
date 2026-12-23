import { type KromieMove, kromie } from '#site/lib/pictures';

const WIDTH = 480;

const HEIGHTS: Record<KromieMove, number> = {
  juggle: 589,
  lost: 480,
  love: 545,
  perch: 523,
  think: 480,
  wave: 523,
};

export interface KromieProps {
  does: KromieMove;
  className?: string;
}

/** A Kromie, the mascot of KROMA, in a short move that repeats. It stands still for
 *  a reader who asked for less motion. */
export function Kromie({ does, className = '' }: Readonly<KromieProps>) {
  const { moving, still } = kromie(does);
  return (
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
      <source type="image/avif" srcSet={moving} />
      <img src={still} alt="" width={WIDTH} height={HEIGHTS[does]} className={className} />
    </picture>
  );
}
