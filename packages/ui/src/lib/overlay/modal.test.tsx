// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from './modal.component';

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
});
