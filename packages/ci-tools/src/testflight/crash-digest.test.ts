import { describe, expect, it } from 'vitest';
import { crashDigest } from './crash-digest';

const header = JSON.stringify({ app_name: 'KROMA', bug_type: '309' });

const ips = (body: unknown) => `${header}\n${JSON.stringify(body)}`;

const JS_FATAL = {
  exception: { type: 'EXC_CRASH', signal: 'SIGABRT' },
  exceptionReason: { composed_message: 'Unhandled JS Exception: TypeError: x is undefined' },
  asi: { 'libsystem_c.dylib': ['abort() called'] },
  termination: { indicator: 'Abort trap: 6' },
  faultingThread: 1,
  usedImages: [{ name: 'KROMA' }, { name: 'libsystem_kernel.dylib' }],
  lastExceptionBacktrace: [{ imageIndex: 0, symbol: 'RCTFatal' }],
  threads: [{ frames: [] }, { frames: [{ imageIndex: 1, imageOffset: 4242 }, { symbol: 'main' }] }],
};

const TEXT_LOG = [
  'Incident Identifier: 1234',
  'Hardware Model: iPhone16,2',
  'Date/Time:           2026-12-30 11:21:33.4567 +1300',
  'Launch Time:         2026-12-30 11:21:30.1234 +1300',
  'Exception Type:  EXC_BAD_ACCESS (SIGSEGV)',
  'Exception Codes: KERN_INVALID_ADDRESS at 0x0',
  'Triggered by Thread:  3',
  '',
  'Thread 0 name:  Dispatch queue: com.apple.main-thread',
  'Thread 0:',
  '0 libsystem_kernel.dylib mach_msg2_trap',
  '',
  'Thread 3 name:  Dispatch queue: com.example.queue',
  'Thread 3 Crashed:',
  '0 KROMA facebook::react::Foo + 12',
  '1 KROMA facebook::react::Bar + 40',
  '',
  'Thread 4:',
  '0 libsystem_pthread.dylib start_wqthread',
].join('\n');

describe('crashDigest', () => {
  it('reads the exception, the JavaScript error and both backtraces of an .ips log', () => {
    expect(crashDigest(ips(JS_FATAL))).toEqual([
      'Exception: EXC_CRASH SIGABRT',
      'Reason: Unhandled JS Exception: TypeError: x is undefined',
      'Termination: Abort trap: 6',
      'Application: abort() called',
      'Last exception backtrace:',
      '0 KROMA RCTFatal',
      'Thread 1 crashed:',
      '0 libsystem_kernel.dylib +4242',
      '1 ? main',
    ]);
  });

  it('says what it can of an .ips log with no exception or threads', () => {
    expect(crashDigest(ips({ termination: {} }))).toEqual(['Thread ? crashed:']);
  });

  it('keeps the exception lines and the crashed thread of a text log, and no other thread', () => {
    expect(crashDigest(TEXT_LOG)).toEqual([
      'Closed at 2026-12-29T22:21:33.456Z, 3.3 s after it opened',
      'Exception Type:  EXC_BAD_ACCESS (SIGSEGV)',
      'Exception Codes: KERN_INVALID_ADDRESS at 0x0',
      'Triggered by Thread:  3',
      'Thread 3 name:  Dispatch queue: com.example.queue',
      'Thread 3 Crashed:',
      '0 KROMA facebook::react::Foo + 12',
      '1 KROMA facebook::react::Bar + 40',
    ]);
  });

  it('says how long an .ips log had the app open, in UTC', () => {
    const times = {
      procLaunch: '2026-12-30 11:20:00 -0330',
      captureTime: '2026-12-30 11:21:30.5000 -0330',
    };

    expect(crashDigest(ips(times))).toEqual([
      'Closed at 2026-12-30T14:51:30.500Z, 90.5 s after it opened',
      'Thread ? crashed:',
    ]);
  });

  it.each([
    { procLaunch: '2026-12-30 11:20:00 +0100' },
    { captureTime: '2026-12-30 11:20:00 +0100' },
    { procLaunch: 'unknown', captureTime: '2026-12-30 11:20:00 +0100' },
  ])('says nothing of a time a log does not give: %o', (times) => {
    expect(crashDigest(ips(times))).toEqual(['Thread ? crashed:']);
  });

  it.each([
    { thread: { queue: 'com.example.queue', name: 'worker' }, called: 'worker, com.example.queue' },
    { thread: { name: 'worker' }, called: 'worker' },
  ])('names the crashed thread of an .ips log $called', ({ thread, called }) => {
    expect(crashDigest(ips({ faultingThread: 0, threads: [thread] }))).toEqual([
      `Thread 0 crashed (${called}):`,
    ]);
  });

  it('takes no thread of an .ips log for the crashed one when it says none', () => {
    const threads = [{ name: 'first' }, { name: 'second' }];

    expect(crashDigest(ips({ threads }))).toEqual(['Thread ? crashed:']);
  });

  it('passes over the empty name of a crashed thread', () => {
    expect(crashDigest('Thread 5 name:\nThread 5 Crashed:\n0 KROMA f0')).toEqual([
      'Thread 5 Crashed:',
      '0 KROMA f0',
    ]);
  });

  it('cuts a long backtrace after thirty frames', () => {
    const frames = Array.from({ length: 40 }, (_, n) => `${n} KROMA f${n}`);

    const digest = crashDigest(['Thread 0 Crashed:', ...frames].join('\n'));

    expect(digest).toHaveLength(31);
    expect(digest.at(-1)).toBe('29 KROMA f29');
  });

  it('masks the addresses an error message carries', () => {
    const reason = {
      exceptionReason: {
        composed_message:
          'TypeError: Network request failed for https://kroma.example.test:4443/api/x?a=1 from 192.168.1.2 for ana@example.test',
      },
    };

    expect(crashDigest(ips(reason))[0]).toBe(
      'Reason: TypeError: Network request failed for [url] from [ip] for [email]',
    );
  });

  it('reads a log whose body is not JSON as text', () => {
    expect(crashDigest(`${header}\nException Type: EXC_CRASH`)).toEqual([
      'Exception Type: EXC_CRASH',
    ]);
  });
});
