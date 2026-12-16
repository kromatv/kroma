import type { LogEntry } from '@kromatv/client/admin';

/** What a log line says, apart from where in the code it was written. */
export interface LineParts {
  target: string;
  message: string;
}

const PATH_END = ': ';

/** A line's target and message. A module's line keeps its target at the head
 *  of its message (`kroma_vpn::tunnel: up`), and it comes apart the same way
 *  as the core's; a message that opens on anything but a code path stays
 *  whole. */
export function lineParts(entry: Pick<LogEntry, 'target' | 'message'>): LineParts {
  if (entry.target) {
    return { target: entry.target, message: entry.message };
  }
  const end = entry.message.indexOf(PATH_END);
  const head = end > 0 ? entry.message.slice(0, end) : '';
  if (!head.includes('::') || /\s/.test(head)) {
    return { target: '', message: entry.message };
  }
  return { target: head, message: entry.message.slice(end + PATH_END.length) };
}
