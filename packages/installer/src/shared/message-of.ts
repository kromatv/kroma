/** What went wrong, as the text to show: an error's message, anything else as it reads. */
export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
