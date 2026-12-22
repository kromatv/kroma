const files = import.meta.glob<string>('../assets/home/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Where a picture of the home page is served, by its name in `src/assets/home`. */
export function picture(name: string): string {
  const url = files[`../assets/home/${name}.webp`];
  if (!url) {
    throw new Error(`No picture is called ${name}`);
  }
  return url;
}
