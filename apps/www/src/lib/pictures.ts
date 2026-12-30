import type { KromiePart } from '#site/lib/kromie-parts';

const files = import.meta.glob<string>(
  ['../assets/home/*.webp', '../assets/screens/*.webp', '../assets/kromies/live/*.webp'],
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
);

function address(name: string, file: string): string {
  const url = files[`../assets/${file}`];
  if (!url) {
    throw new Error(`No picture is called ${name}`);
  }
  return url;
}

/** Where a picture of the home page is served, by its name in `src/assets/home`. */
export function picture(name: string): string {
  return address(name, `home/${name}.webp`);
}

/** Where the first instant of a live Kromie is served, as a picture. */
export function liveKromie(part: KromiePart): string {
  return address(part, `kromies/live/${part}.webp`);
}

/** Where the picture of KROMA on a screen of this kind is served, with this film. */
export function screenshot(
  device: 'laptop' | 'tablet' | 'phone' | 'handheld',
  film: string,
): string {
  return address(film, `screens/${device}-${film}.webp`);
}
