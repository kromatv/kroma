// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from './modal.component';
import { closeNewestModal } from './modal-escape';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, Modal: HostModal };
});

function HostModal({
  supportedOrientations,
  visible,
  children,
}: Readonly<{ supportedOrientations?: string[]; visible?: boolean; children?: ReactNode }>) {
  return visible ? <div data-sides={supportedOrientations?.join(' ')}>{children}</div> : null;
}

afterEach(cleanup);

describe('Modal', () => {
  it('turns to every side the screen under it turns to', () => {
    render(
      <Modal visible transparent>
        <Text>Inside</Text>
      </Modal>,
    );

    expect(screen.getByText('Inside').closest('[data-sides]')?.getAttribute('data-sides')).toBe(
      'portrait portrait-upside-down landscape-left landscape-right',
    );
  });

  it('shows nothing while it is not visible', () => {
    render(
      <Modal visible={false}>
        <Text>Inside</Text>
      </Modal>,
    );

    expect(screen.queryByText('Inside')).toBeNull();
  });

  it('asks only the newest open modal to close', () => {
    const under = vi.fn();
    const over = vi.fn();
    render(
      <>
        <Modal visible onRequestClose={under} />
        <Modal visible onRequestClose={over} />
      </>,
    );

    const closed = closeNewestModal();

    expect(closed).toBe(true);
    expect(over).toHaveBeenCalledOnce();
    expect(under).not.toHaveBeenCalled();
  });

  it('keeps the press from the modals under one that cannot close', () => {
    const under = vi.fn();
    render(
      <>
        <Modal visible onRequestClose={under} />
        <Modal visible />
      </>,
    );

    const closed = closeNewestModal();

    expect(closed).toBe(true);
    expect(under).not.toHaveBeenCalled();
  });

  it('passes over a modal that is not visible', () => {
    const shown = vi.fn();
    const hidden = vi.fn();
    render(
      <>
        <Modal visible onRequestClose={shown} />
        <Modal visible={false} onRequestClose={hidden} />
      </>,
    );

    closeNewestModal();

    expect(shown).toHaveBeenCalledOnce();
    expect(hidden).not.toHaveBeenCalled();
  });

  it('counts a modal with no visible prop as open, as React Native does', () => {
    const close = vi.fn();
    render(<Modal onRequestClose={close} />);

    closeNewestModal();

    expect(close).toHaveBeenCalledOnce();
  });

  it('asks the latest handler a modal was given', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(<Modal visible onRequestClose={first} />);
    rerender(<Modal visible onRequestClose={latest} />);

    closeNewestModal();

    expect(latest).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  it('says no modal was open once the last one closed', () => {
    const { unmount } = render(<Modal visible onRequestClose={vi.fn()} />);
    unmount();

    expect(closeNewestModal()).toBe(false);
  });
});
