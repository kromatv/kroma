/** `value` when it is a path inside this site that is safe to send a person
 * to after signing in. A backslash counts as a slash to the URL parser
 * (`/\evil.com` resolves to `https://evil.com/`), so the second character is
 * refused either way, and the pages that only exist to sign someone in are
 * dropped so arriving there cannot loop. */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) {
    return undefined;
  }
  if (value[1] === '/' || value[1] === '\\') {
    return undefined;
  }
  return value.startsWith('/login') || value.startsWith('/sso') ? undefined : value;
}

/** The page of this site a person was on their way to when it asked them to
 * sign in, else its home. */
export function wantedPath(): string {
  return safeRedirect(new URLSearchParams(window.location.search).get('redirect')) ?? '/';
}
