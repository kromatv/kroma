const agreed = new Set<string>();

/** The person agreed to go to the server at `url`, on this run of the app. */
export function agreeTo(url: string): void {
  agreed.add(url);
}

/** Whether they did. */
export function hasAgreedTo(url: string): boolean {
  return agreed.has(url);
}
