/** Lets go of what the element plays, and of what it had buffered. */
export function clearSource(v: HTMLVideoElement): void {
  v.removeAttribute('src');
  v.load();
}

/** Plays a url with the browser's own decoder. */
export function playUrl(v: HTMLVideoElement, url: string): () => void {
  v.src = url;
  v.preload = 'auto';
  return () => clearSource(v);
}
