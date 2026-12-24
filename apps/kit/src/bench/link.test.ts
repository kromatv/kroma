import { describe, expect, it } from 'vitest';
import { benchLink } from './link';

describe('benchLink', () => {
  it('reads where the report goes and what to measure', () => {
    const link = benchLink('kroma-kit://bench?to=http%3A%2F%2Flocalhost%3A4100%2Freport&only=card');

    expect(link).toEqual({ to: 'http://localhost:4100/report', only: 'card' });
  });

  it('measures everything when no component is named', () => {
    expect(benchLink('kroma-kit://bench?to=http://localhost/report')?.only).toBe('');
  });

  it.each([null, 'kroma-kit://story/card', 'kroma-kit://bench?only=card'])(
    'leaves %s to the workbench',
    (url) => {
      expect(benchLink(url)).toBeNull();
    },
  );
});
