import type { OnScreenData } from '@kromatv/ui';
import { onScreen } from '@kromatv/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SceneLine } from './scene-line.component';

const FILM: OnScreenData = {
  cast: [{ id: '1', name: 'Ada Moreau', seen: [{ startMs: 60_000, endMs: 90_000 }] }],
  songs: [],
};

describe('the line that says who is on screen, on the phone', () => {
  it('names them and opens the list', () => {
    const open = vi.fn();
    render(onScreen(<SceneLine data={FILM} cur={61.4} onPress={open} />));

    fireEvent.click(screen.getByRole('button', { name: /Ada Moreau/ }));

    expect(open).toHaveBeenCalledOnce();
  });

  it.each([
    ['before the answer', undefined],
    ['for a film nobody was found in', { cast: [], songs: [] }],
  ])('is not there %s', (_, data) => {
    render(onScreen(<SceneLine data={data} cur={61} onPress={vi.fn()} />));

    expect(screen.queryByRole('button')).toBeNull();
  });
});
