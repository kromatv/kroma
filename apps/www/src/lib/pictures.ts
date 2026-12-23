const files = import.meta.glob<string>(['../assets/home/*.webp', '../assets/kromies/*'], {
  eager: true,
  query: '?url',
  import: 'default',
});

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

/** What a Kromie can be seen doing at the top of a page. */
export type KromieMove = 'juggle' | 'lost' | 'love' | 'perch' | 'think' | 'wave';

/** Where the two pictures of a move are served: the one that plays, and the one that stands still. */
export function kromie(move: KromieMove): { moving: string; still: string } {
  return {
    moving: address(move, `kromies/${move}.avif`),
    still: address(move, `kromies/${move}.webp`),
  };
}
