const ahead = new Set<HTMLImageElement>();

const fetched = (src: string) => Object.assign(new Image(), { decoding: 'async', src });

/** Fetches the pictures at `urls`, so that the page about to open draws them at once. They
 * take the place of the ones asked for before, whose fetching stops where it is. */
export function picturesAhead(urls: readonly string[]): void {
  const before = [...ahead];
  ahead.clear();
  urls.forEach((src) => ahead.add(fetched(src)));
  before
    .filter((picture) => !picture.complete)
    .forEach((picture) => picture.removeAttribute('src'));
}
