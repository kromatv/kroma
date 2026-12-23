import moving from '#site/assets/kromies/perch.avif?url';
import still from '#site/assets/kromies/perch.webp?url';

export interface PopcornKromieProps {
  className: string;
}

/** A Kromie that eats popcorn, seated, for the top of a television. It stands still for a
 *  reader who asked for less motion. */
export function PopcornKromie({ className }: Readonly<PopcornKromieProps>) {
  return (
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
      <source type="image/avif" srcSet={moving} />
      <img src={still} alt="" width={480} height={523} className={className} />
    </picture>
  );
}
