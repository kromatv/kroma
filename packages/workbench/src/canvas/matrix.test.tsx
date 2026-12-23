// @vitest-environment jsdom

import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Matrix } from './matrix.component';

afterEach(cleanup);

const draw = (args: Record<string, unknown>) => (
  <Text>{[args.label, args.tone, args.size].join('/')}</Text>
);

const ARGS = { label: 'Play', tone: 'neutral', size: 'md' };

describe('Matrix', () => {
  it('draws every option of a group, the other props held where they are', () => {
    const rows = [
      { group: 'tone', options: ['neutral', 'danger'] },
      { group: 'size', options: ['sm', 'lg'] },
    ];
    render(onScreen(<Matrix rows={rows} args={ARGS} render={draw} />));

    const drawn = screen.getAllByText(/^Play\//).map((cell) => cell.textContent);

    expect(drawn).toEqual([
      'Play/neutral/md',
      'Play/danger/md',
      'Play/neutral/sm',
      'Play/neutral/lg',
    ]);
    expect(screen.getByText('tone')).toBeTruthy();
    expect(screen.getByText('danger')).toBeTruthy();
  });

  it('says so when the component declares no variants', () => {
    render(onScreen(<Matrix rows={[]} args={ARGS} render={draw} />));

    expect(screen.getByText('This component declares no variants.')).toBeTruthy();
  });
});
