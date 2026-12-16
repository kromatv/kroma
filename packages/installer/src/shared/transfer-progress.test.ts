import { describe, expect, it } from 'vitest';
import { transferProgress } from './transfer-progress';

describe('transferProgress', () => {
  it('logs each fifth of the transfer and stays quiet in between', () => {
    const lines: string[] = [];
    const progress = transferProgress('sending KROMA.apk', (line) => lines.push(line));

    for (const sent of [10, 20, 35, 41, 99, 100]) {
      progress(sent, 100);
    }

    expect(lines).toEqual([
      'sending KROMA.apk, 20%',
      'sending KROMA.apk, 41%',
      'sending KROMA.apk, 99%',
    ]);
  });

  it('says nothing about a transfer of no bytes', () => {
    const lines: string[] = [];

    transferProgress('pushing KROMA.wgt', (line) => lines.push(line))(0, 0);

    expect(lines).toEqual([]);
  });
});
