// "When <state>, only <allow> may stay, and the rest goes to <to>." The first rule that matches
// wins.

export interface RedirectRule<S, R extends string, T extends R = R> {
  when: (state: S) => boolean;
  to: T;
  allow: readonly R[];
}

/** Returns the redirect target, or `null` when the current screen is already
 * allowed (or no rule applies). */
export function resolveRedirect<S, R extends string, T extends R>(
  rules: readonly RedirectRule<S, R, T>[],
  state: S,
  current: R,
): T | null {
  for (const rule of rules) {
    if (rule.when(state)) {
      return rule.allow.includes(current) ? null : rule.to;
    }
  }
  return null;
}
