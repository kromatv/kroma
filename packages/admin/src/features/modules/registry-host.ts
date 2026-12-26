/** The host an address names, or the text itself while it is not one yet. */
export function hostOf(url: string): string {
  return URL.canParse(url) ? new URL(url).host : url;
}
