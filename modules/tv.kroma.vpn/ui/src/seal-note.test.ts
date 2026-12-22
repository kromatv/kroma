import { describe, expect, it } from 'vitest';
import { bypassedBytes, sealNote } from './seal-note';
import { bandwidthView } from './vpn.fixture';

describe('sealNote', () => {
  it('says there is no bridge before it says anything about a seal', () => {
    const note = sealNote(
      bandwidthView({
        bridgeConfigured: false,
        totals: { unsealedDownBytes: 4096, unsealedSecs: 60 },
      }),
    );

    expect(note).toEqual({ kind: 'noBridge' });
  });

  it('reports the bytes that moved outside the tunnel over a gap in it', () => {
    const note = sealNote(
      bandwidthView({ totals: { unsealedDownBytes: 4000, unsealedUpBytes: 96, unsealedSecs: 60 } }),
    );

    expect(note).toEqual({ kind: 'leaked', bytes: 4096 });
  });

  it('reports a bridge that was down even when nothing moved through it', () => {
    const note = sealNote(bandwidthView({ totals: { sealedSecs: 3540, unsealedSecs: 60 } }));

    expect(note).toEqual({ kind: 'gap', secs: 60 });
  });

  it('calls a window sealed only when nothing left the tunnel and it never dropped', () => {
    const note = sealNote(
      bandwidthView({ totals: { sealedDownBytes: 9_000_000, sealedSecs: 3600 } }),
    );

    expect(note).toEqual({ kind: 'sealed' });
  });
});

describe('bypassedBytes', () => {
  it('adds up what an external client moved, which the bridge never carried', () => {
    const bytes = bypassedBytes(
      bandwidthView({ totals: { bypassDownBytes: 700, bypassUpBytes: 300 } }),
    );

    expect(bytes).toBe(1000);
  });
});
