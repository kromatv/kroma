import { CrashReport } from '@kromatv/client/diagnostics';
import { describe, expect, it } from 'vitest';
import { crashReport } from './crash-report';

const PLACE = {
  platform: 'ios',
  capturedAt: 42,
  build: { version: '0.1.41', commit: 'abc123' },
  device: { model: 'iPhone 14 Pro Max', os: 'iOS 27.3' },
};

describe('crashReport', () => {
  it('says what was thrown, where, and on which build of which device', () => {
    const failure = { message: 'x is undefined', stack: 'at Home', componentStack: 'in Tabs' };

    const report = crashReport(failure, PLACE);

    expect(report).toEqual({
      ...PLACE,
      message: 'x is undefined',
      stack: 'at Home\n\nin Tabs',
    });
  });

  it('has a message even for an error that says nothing', () => {
    const report = crashReport({ message: '' }, PLACE);

    expect(report).toEqual({ ...PLACE, message: 'Unknown error', stack: '' });
  });

  it('is cut to what a server takes', () => {
    const failure = { message: 'm'.repeat(5000), stack: 's'.repeat(50_000) };

    const report = crashReport(failure, PLACE);

    expect(CrashReport.safeParse(report).success).toBe(true);
    expect(report.message).toHaveLength(2000);
    expect(report.stack).toHaveLength(16_000);
  });
});
