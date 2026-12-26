import type { QueueBoard } from './queue-board';

export function pauseTransfer(board: QueueBoard, id: string): void {
  const handle = board.handles.get(id);
  if (handle) {
    board.park(id);
    handle.pause();
  }
}

export function resumeTransfer(board: QueueBoard, id: string): void {
  const handle = board.handles.get(id);
  if (handle) {
    board.unpark(id);
    handle.resume();
  }
}

/** Takes a title out of the queue, or stops its transfer: at once when the
 * platform has its task, as soon as it does otherwise. */
export function cancelTransfer(board: QueueBoard, id: string): void {
  if (board.queue.includes(id)) {
    board.lineUp(board.queue.filter((queued) => queued !== id));
    board.forget(id);
    board.pace.drop(id);
    board.keepWanted();
    return;
  }
  board.leave(id);
  const handle = board.handles.get(id);
  if (handle) {
    handle.cancel();
  } else if (board.running.has(id)) {
    board.cancelEarly(id);
  }
}
