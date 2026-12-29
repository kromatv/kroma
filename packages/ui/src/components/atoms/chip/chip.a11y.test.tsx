import { render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { onScreen } from '#ui/testing';
import { Chip } from './chip.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

const state = (name: string, claim: string) =>
  screen.getByRole('button', { name }).getAttribute(claim);

describe('what a chip claims about itself', () => {
  it('says a filter is on, so the fill is not the only way to know', () => {
    render(<Chip label="Avec des manquants" active onPress={() => {}} />);

    expect(state('Avec des manquants', 'aria-pressed')).toBe('true');
  });

  it('says it is off rather than saying nothing, so the control reads as a toggle', () => {
    render(<Chip label="Avec des manquants" onPress={() => {}} />);

    expect(state('Avec des manquants', 'aria-pressed')).toBe('false');
  });

  it('says the one chosen of a set as a button says it', () => {
    render(<Chip label="Films" active selected onPress={() => {}} />);

    expect(state('Films', 'aria-pressed')).toBe('true');
    expect(state('Films', 'aria-selected')).toBeNull();
  });

  it('lets a call site state the toggle itself, against the fill if it must', () => {
    render(<Chip label="Films" active pressed={false} onPress={() => {}} />);

    expect(state('Films', 'aria-pressed')).toBe('false');
  });

  it('counts aloud what it counts on screen', () => {
    render(<Chip label="Films" count={12} />);

    expect(screen.getByLabelText('Films, 12').textContent).toBe('Films12');
  });
});
