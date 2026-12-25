/** Runs `work`, then `undo`, also when the command is stopped before the end. */
export async function thenUndo<T>(work: () => Promise<T>, undo: () => void): Promise<T> {
  process.once('exit', undo);
  try {
    return await work();
  } finally {
    process.off('exit', undo);
    undo();
  }
}
