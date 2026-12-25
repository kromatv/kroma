import { describe, expect, it } from 'vitest';
import { titleLengthMs } from './title-length';

const withRuntime = (runtime: number | null) => ({ runtime });

describe('the length of a title', () => {
  it('reads the length of its file', () => {
    expect(titleLengthMs({ durationMs: 9_960_000, metadata: withRuntime(120) })).toBe(9_960_000);
  });

  it('takes the runtime its provider gave when the file runs under a minute', () => {
    expect(titleLengthMs({ durationMs: 12_000, metadata: withRuntime(166) })).toBe(9_960_000);
  });

  it('believes a file that runs exactly a minute', () => {
    expect(titleLengthMs({ durationMs: 60_000, metadata: withRuntime(166) })).toBe(60_000);
  });

  it('takes the runtime its provider gave when the file has no length', () => {
    expect(titleLengthMs({ durationMs: null, metadata: withRuntime(90) })).toBe(5_400_000);
  });

  it('is 0 when neither the file nor the provider knows one', () => {
    expect(titleLengthMs({ durationMs: 12_000, metadata: withRuntime(null) })).toBe(0);
    expect(titleLengthMs({ durationMs: null, metadata: null })).toBe(0);
  });
});
