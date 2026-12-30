import { z } from 'zod';

const FRAMES = 30;
const KEPT = /^(Exception|Termination|Triggered by|Crashed Thread|Application Specific)/;
const BACKTRACE = /^(Last Exception Backtrace|Thread \d+ Crashed)/;
const CRASHED = /^Thread \d+ Crashed/;
const THREAD_NAME = /^Thread \d+ name:\s*\S/;
const CLOSED = /^Date\/Time:(.+)$/m;
const OPENED = /^Launch Time:(.+)$/m;
const MOMENT = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)(\.\d{1,3})?\d* ([+-]\d\d)(\d\d)/;
const ADDRESSES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b[a-z][a-z\d+.-]*:\/\/[^\s"')]+/gi, '[url]'],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[ip]'],
];

const Frame = z.object({
  imageIndex: z.number().optional(),
  imageOffset: z.number().optional(),
  symbol: z.string().optional(),
});

const Thread = z.object({
  name: z.string().optional(),
  queue: z.string().optional(),
  frames: z.array(Frame).optional(),
});

const Ips = z.object({
  captureTime: z.string().optional(),
  procLaunch: z.string().optional(),
  exception: z.object({ type: z.string(), signal: z.string().optional() }).optional(),
  exceptionReason: z.object({ composed_message: z.string() }).optional(),
  asi: z.record(z.string(), z.array(z.string())).optional(),
  termination: z.object({ indicator: z.string().optional() }).optional(),
  faultingThread: z.number().optional(),
  threads: z.array(Thread).optional(),
  lastExceptionBacktrace: z.array(Frame).optional(),
  usedImages: z.array(z.object({ name: z.string().optional() })).optional(),
});

type Ips = z.infer<typeof Ips>;
type Frame = z.infer<typeof Frame>;
type Thread = z.infer<typeof Thread>;

function momentOf(written = ''): number {
  const [, day, time, fraction = '', hours, minutes] = MOMENT.exec(written.trim()) ?? [];
  return Date.parse(`${day}T${time}${fraction}${hours}:${minutes}`);
}

function timeOpen(opened?: string, closed?: string): string[] {
  const [from, to] = [momentOf(opened), momentOf(closed)];
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return [];
  }
  const seconds = ((to - from) / 1000).toFixed(1);
  return [`Closed at ${new Date(to).toISOString()}, ${seconds} s after it opened`];
}

function ipsBody(log: string): Ips | null {
  const body = log.slice(log.indexOf('\n') + 1);
  try {
    const parsed = Ips.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function frameLines(ips: Ips, frames: readonly Frame[] = []): string[] {
  return frames.slice(0, FRAMES).map((frame, n) => {
    const image = ips.usedImages?.[frame.imageIndex ?? -1]?.name ?? '?';
    const offset = `+${frame.imageOffset ?? 0}`;
    return `${n} ${image} ${frame.symbol ?? offset}`;
  });
}

function ipsHead(ips: Ips): string[] {
  const { exception, exceptionReason, termination } = ips;
  const said = Object.values(ips.asi ?? {}).flat();
  return [
    exception ? `Exception: ${exception.type} ${exception.signal ?? ''}`.trim() : '',
    exceptionReason ? `Reason: ${exceptionReason.composed_message}` : '',
    termination?.indicator ? `Termination: ${termination.indicator}` : '',
    ...said.map((line) => `Application: ${line}`),
  ].filter(Boolean);
}

function nameOf(thread?: Thread): string {
  const names = [thread?.name, thread?.queue].filter(Boolean);
  return names.length > 0 ? ` (${names.join(', ')})` : '';
}

function crashedThread(ips: Ips): string[] {
  const thread = ips.threads?.[ips.faultingThread ?? -1];
  return [
    `Thread ${ips.faultingThread ?? '?'} crashed${nameOf(thread)}:`,
    ...frameLines(ips, thread?.frames),
  ];
}

function ipsDigest(ips: Ips): string[] {
  const thrown = ips.lastExceptionBacktrace ?? [];
  return [
    ...timeOpen(ips.procLaunch, ips.captureTime),
    ...ipsHead(ips),
    ...(thrown.length > 0 ? ['Last exception backtrace:', ...frameLines(ips, thrown)] : []),
    ...crashedThread(ips),
  ];
}

const said = (log: string, field: RegExp) => field.exec(log)?.[1];

const isKept = (line: string, next = '') =>
  KEPT.test(line) || (THREAD_NAME.test(line) && CRASHED.test(next));

function textDigest(log: string): string[] {
  const kept: string[] = [];
  const lines = log.split('\n');
  let left = 0;
  for (const [n, line] of lines.entries()) {
    if (BACKTRACE.test(line)) {
      left = FRAMES + 1;
    }
    if (left > 0 && line.trim() === '') {
      left = 0;
    }
    if (left > 0 || isKept(line, lines[n + 1])) {
      kept.push(line);
      left = Math.max(0, left - 1);
    }
  }
  return [...timeOpen(said(log, OPENED), said(log, CLOSED)), ...kept];
}

const mailbox = (word: string) => word.indexOf('@') > 0 && word.indexOf('@') < word.length - 1;

function masked(line: string): string {
  const words = line.split(' ').map((word) => (mailbox(word) ? '[email]' : word));
  return ADDRESSES.reduce((text, [address, mask]) => text.replace(address, mask), words.join(' '));
}

/**
 * What a crash log says about the crash: how long the app had been open, the
 * exception, its reason (where a React Native app writes the JavaScript error),
 * and the backtraces, from an `.ips` log or a text `.crash` one alike. Every
 * URL, email and IP address in it is masked, and a time is in UTC, since the
 * digest goes to a public log and a clock's offset says where a tester is.
 */
export function crashDigest(log: string): string[] {
  const ips = ipsBody(log);
  return (ips ? ipsDigest(ips) : textDigest(log)).map(masked);
}
