// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { declared, onScreen } from '#ui/testing';
import { CreditsCard } from './credits-card.component';

function card(over: Partial<React.ComponentProps<typeof CreditsCard>> = {}) {
  const onPlay = vi.fn();
  const onCancel = vi.fn();
  const item = { title: 'The Pointy End', subtitle: 'S1 E8', posterUrl: '/art.jpg' };
  const times = { secondsLeft: 3, total: 5 };
  const view = render(
    onScreen(
      <CreditsCard
        {...times}
        item={item}
        lift={56}
        onPlay={onPlay}
        onCancel={onCancel}
        {...over}
      />,
    ),
  );
  return { ...view, onPlay, onCancel };
}

describe('CreditsCard', () => {
  it('offers the next episode now, and a way to stay', () => {
    const { onPlay, onCancel } = card();

    fireEvent.click(screen.getByLabelText('Play now'));
    fireEvent.click(screen.getByLabelText('Cancel'));

    expect(screen.getByText('The Pointy End')).toBeTruthy();
    expect(onPlay).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('stands as high as the controls under it need', () => {
    const { container } = card({ lift: 240 });

    const anchored = [...container.querySelectorAll('*')].filter(
      (element) => declared(element, 'bottom') === '240px',
    );

    expect(anchored).toHaveLength(1);
  });

  it.each([
    ['keeps its picture on a stage with the height for it', 900, 1],
    ['leaves the picture out on a phone on its side', 342, 0],
  ])('%s', (_, stageHeight, pictures) => {
    const { container } = card({ stageHeight });

    expect(container.querySelectorAll('img, [style*="art.jpg"]')).toHaveLength(pictures);
  });
});
