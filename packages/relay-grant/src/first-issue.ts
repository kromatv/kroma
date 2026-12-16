interface Issues {
  readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[];
}

/** The first problem zod found, naming the field and never the value: the raw issue list and
 *  `z.treeifyError` echo the received payload back into the response. Typed by shape because
 *  `@hono/zod-validator` hands back zod's core `$ZodError`, not the `ZodError` class. */
export function firstIssue(error: Issues): string {
  const issue = error.issues[0];
  if (!issue) {
    return 'invalid request';
  }
  const path = issue.path.join('.');
  return path ? `${path}: ${issue.message}` : issue.message;
}
