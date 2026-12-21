import { z } from 'zod';

const FRAMES = 30;
const KEPT = /^(Exception|Termination|Triggered by|Crashed Thread|Application Specific)/;
const BACKTRACE = /^(Last Exception Backtrace|Thread \d+ Crashed)/;
const ADDRESSES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b[a-z][a-z\d+.-]*:\/\/[^\s"')]+/gi, '[url]'],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[ip]'],
];

const Frame = z.object({
  imageIndex: z.number().optional(),
  imageOffset: z.number().optional(),
  symbol: z.string().optional(),
});

const Ips = z.object({
  exception: z.object({ type: z.string(), signal: z.string().optional() }).optional(),
  exceptionReason: z.object({ composed_message: z.string() }).optional(),
  asi: z.record(z.string(), z.array(z.string())).optional(),
  termination: z.object({ indicator: z.string().optional() }).optional(),
  faultingThread: z.number().optional(),
  threads: z.array(z.object({ frames: z.array(Frame).optional() })).optional(),
  lastExceptionBacktrace: z.array(Frame).optional(),
  usedImages: z.array(z.object({ name: z.string().optional() })).optional(),
});

type Ips = z.infer<typeof Ips>;
type Frame = z.infer<typeof Frame>;

function ipsBody(log: string): Ips | null {
  const body = log.slice(log.indexOf('\n') + 1);
  try {
    const parsed = Ips.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function frameLines(ips: Ips, frames: readonly Frame[]): string[] {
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

function ipsDigest(ips: Ips): string[] {
  const thread = ips.threads?.[ips.faultingThread ?? -1]?.frames ?? [];
  const thrown = ips.lastExceptionBacktrace ?? [];
  return [
    ...ipsHead(ips),
    ...(thrown.length > 0 ? ['Last exception backtrace:', ...frameLines(ips, thrown)] : []),
    `Thread ${ips.faultingThread ?? '?'} crashed:`,
    ...frameLines(ips, thread),
  ];
}

function textDigest(log: string): string[] {
  const kept: string[] = [];
  let left = 0;
  for (const line of log.split('\n')) {
    if (BACKTRACE.test(line)) {
      left = FRAMES + 1;
    }
    if (left > 0 && line.trim() === '') {
      left = 0;
    }
    if (left > 0 || KEPT.test(line)) {
      kept.push(line);
      left = Math.max(0, left - 1);
    }
  }
  return kept;
}

const mailbox = (word: string) => word.indexOf('@') > 0 && word.indexOf('@') < word.length - 1;

function masked(line: string): string {
  const words = line.split(' ').map((word) => (mailbox(word) ? '[email]' : word));
  return ADDRESSES.reduce((text, [address, mask]) => text.replace(address, mask), words.join(' '));
}

/**
 * What a crash log says about the crash: the exception, its reason (where a
 * React Native app writes the JavaScript error), and the backtraces, from an
 * `.ips` log or a text `.crash` one alike. Every URL, email and IP address in
 * it is masked, since the digest goes to a public log.
 */
export function crashDigest(log: string): string[] {
  const ips = ipsBody(log);
  return (ips ? ipsDigest(ips) : textDigest(log)).map(masked);
}
