/** Which prefix each space uses: one per space, and never one of another's. */
export class Prefixes {
  readonly #used = new Map<string, string>();
  readonly #owners = new Map<string, string>();

  /** Why `space` may not use `prefix`, or `null` when it may. */
  refusal(space: string, prefix: string): string | null {
    const used = this.#used.get(space) ?? prefix;
    this.#used.set(space, used);
    if (used !== prefix) {
      return `space "${space}" already uses prefix "${used}-", but this line uses "${prefix}-". One prefix per space.`;
    }
    const owner = this.#owners.get(prefix) ?? space;
    this.#owners.set(prefix, owner);
    return owner === space
      ? null
      : `prefix "${prefix}-" is already used by space "${owner}". A prefix belongs to one space.`;
  }
}
