/** The route params of a project, from its `owner/repo` id. */
export function projectParams(id: string): { owner: string; repo: string } {
  const cut = id.indexOf('/');
  return { owner: id.slice(0, cut), repo: id.slice(cut + 1) };
}

/** A project's `owner/repo` id, from its route params. */
export function projectId({ owner, repo }: { owner: string; repo: string }): string {
  return `${owner}/${repo}`;
}
