// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { onScreen } from '#ui/testing';
import { TopBar } from './top-bar.component';

describe('the bar over the picture', () => {
  it('names the film, what is wrong with it and what the host can do with it', () => {
    render(
      onScreen(
        <TopBar
          title="Dune"
          subtitle="2021"
          warn="This screen cannot play HEVC"
          actions={<button type="button">Play on TV</button>}
          onBack={vi.fn()}
        />,
      ),
    );

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('2021')).toBeTruthy();
    expect(screen.getByText('This screen cannot play HEVC')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play on TV' })).toBeTruthy();
  });

  it('is the way back and the title when there is nothing else to say', () => {
    const onBack = vi.fn();
    const { container } = render(onScreen(<TopBar title="Dune" onBack={onBack} />));

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('Dune');
  });
});
