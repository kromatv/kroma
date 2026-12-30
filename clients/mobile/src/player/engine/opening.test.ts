import { describe, expect, it } from 'vitest';
import { type Opening, openingCore } from './opening';

const opened = (at: Pick<Opening, 'asFile' | 'startSec'>) =>
  openingCore({ ...at, audioIndex: 0, subtitle: null });

describe('the engine before its first load', () => {
  it('has a file sought to where the title opens', () => {
    expect(opened({ asFile: true, startSec: 1 }).pendingSeek).toBe(1);
  });

  it('has nothing to seek at the start of a file', () => {
    expect(opened({ asFile: true, startSec: 0 }).pendingSeek).toBeNull();
  });

  it('has nothing to seek in a master, which begins where the title opens', () => {
    expect(opened({ asFile: false, startSec: 900 }).pendingSeek).toBeNull();
  });
});
