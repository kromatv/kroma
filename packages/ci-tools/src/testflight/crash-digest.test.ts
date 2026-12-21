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
  'Exception Type:  EXC_BAD_ACCESS (SIGSEGV)',
  'Exception Codes: KERN_INVALID_ADDRESS at 0x0',
  'Triggered by Thread:  3',
  '',
  'Thread 0:',
  '0 libsystem_kernel.dylib mach_msg2_trap',
  '',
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
      'Exception Type:  EXC_BAD_ACCESS (SIGSEGV)',
      'Exception Codes: KERN_INVALID_ADDRESS at 0x0',
      'Triggered by Thread:  3',
      'Thread 3 Crashed:',
      '0 KROMA facebook::react::Foo + 12',
      '1 KROMA facebook::react::Bar + 40',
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
