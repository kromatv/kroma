import { describe, expect, it } from 'vitest';
import type { Break } from './refusals';
import { report } from './report';

const found = (name: string, about: string, says: string): Break => ({
  entry: '@kromatv/ui/kit',
  name,
  about: [about],
  says,
});

describe('report', () => {
  it('puts what has one cause on one line, with every part it is found on', () => {
    const text = report([
      found('Box', 'flex', 'wide'),
      found('Chip', 'Chip', 'is gone'),
      found('Row', 'flex', 'wide'),
    ]);

    expect(text).toBe(
      ['  @kromatv/ui/kit: flex in Box, Row', '    wide', '  @kromatv/ui/kit: Chip is gone'].join(
        '\n',
      ),
    );
  });

  it('cuts a reason that runs on', () => {
    const text = report([found('sizes', 'micro', 'x'.repeat(300))]);

    expect(text.split('\n')[1]).toBe(`    ${'x'.repeat(200)}...`);
  });
});
