// @vitest-environment jsdom

import { CrashReport } from '@kromatv/client/diagnostics';
import { Platform } from 'react-native';
import type { ExceptionData } from 'react-native/Libraries/Core/ExceptionsManager';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let told: (data: ExceptionData) => ExceptionData = (data) => data;
vi.mock('react-native/Libraries/Core/ExceptionsManager', () => ({
  default: {
    unstable_setExceptionDecorator: (next: typeof told) => {
      told = next;
    },
  },
}));
vi.mock('expo-device', () => ({
  modelName: 'iPhone 14 Pro Max',
  osName: 'iOS',
  osVersion: '27.3',
}));
vi.mock('../build-info', () => ({ buildInfo: { version: '0.1.41', commit: 'abc123' } }));
const keepCrash = vi.hoisted(() => vi.fn());
vi.mock('./crash-log', () => ({ keepCrash }));

const { keepCrashes } = await import('./keep-crashes');

function thrown(message: string, name = 'TypeError'): ExceptionData {
  return { message, originalMessage: null, name, componentStack: null };
}

beforeEach(() => {
  keepCrash.mockReset();
  keepCrashes(localStorage);
});

describe('keepCrashes', () => {
  it('keeps what was thrown, with the build and the phone', () => {
    vi.spyOn(Date, 'now').mockReturnValue(42);

    told({
      message: 'TypeError: x is undefined\n\nThis error is located at:\n in Home',
      originalMessage: 'x is undefined',
      name: 'TypeError',
      componentStack: 'in Home',
      extraData: { rawStack: 'at Home' },
    });

    expect(keepCrash.mock.calls).toEqual([
      [
        localStorage,
        {
          message: 'x is undefined',
          stack: 'at Home\n\nin Home',
          platform: Platform.OS,
          capturedAt: 42,
          build: { version: '0.1.41', commit: 'abc123' },
          device: { model: 'iPhone 14 Pro Max', os: 'iOS 27.3' },
        },
      ],
    ]);
  });

  it('makes a report of an error with neither a stack nor another message', () => {
    told(thrown('TypeError: x is undefined'));

    const [, report] = keepCrash.mock.lastCall ?? [];
    expect(CrashReport.parse(report)).toMatchObject({
      message: 'TypeError: x is undefined',
      stack: '',
    });
  });

  it('hands React Native what it was told, unchanged', () => {
    const data = thrown('x is undefined');

    expect(told(data)).toBe(data);
  });

  it('leaves out what the app only writes to its console', () => {
    told(thrown('a warning', 'console.error'));

    expect(keepCrash).not.toHaveBeenCalled();
  });

  it('keeps an error that comes back again and again once', () => {
    told(thrown('x is undefined'));
    told(thrown('x is undefined'));
    told(thrown('y is undefined'));

    expect(keepCrash).toHaveBeenCalledTimes(2);
  });
});
