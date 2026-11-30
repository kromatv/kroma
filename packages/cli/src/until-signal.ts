/** Resolves on the first Ctrl+C or termination request, so a long-running
 *  command can clean up before it exits. */
export function untilSignal(): Promise<void> {
  return new Promise((resolve) => {
    const on = () => {
      process.off('SIGINT', on);
      process.off('SIGTERM', on);
      resolve();
    };
    process.once('SIGINT', on);
    process.once('SIGTERM', on);
  });
}
