// @vitest-environment jsdom

import { HandoffHandle } from '@kromatv/client/handoff';
import type { DiscoveredTv, GrantResult } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheckPrompt } from './check-prompt.component';

const SALON: DiscoveredTv = {
  handle: HandoffHandle.parse('h-salon'),
  name: 'Salon',
  platform: 'tizen',
  check: 'K7QMR',
  confirmRequired: true,
  via: 'server',
};

function English({ children }: Readonly<{ children?: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}

const input = createInputTestHost({ wrapper: English });

afterEach(cleanup);

function show(answer: GrantResult = 'granted') {
  const onGrant = vi.fn(async () => answer);
  const onCancel = vi.fn();
  const { container } = input.render(
    <CheckPrompt device={SALON} onGrant={onGrant} onCancel={onCancel} />,
  );
  input.clearPressGuard();
  return { container, onGrant, onCancel };
}

function type(container: HTMLElement, text: string) {
  const field = container.querySelector('input');
  if (!field) {
    throw new Error('no code field mounted');
  }
  fireEvent.change(field, { target: { value: text } });
}

describe('CheckPrompt', () => {
  it('asks for the code the television is showing, and where to find it', () => {
    show();

    expect(screen.getByText('Type the code Salon is showing')).toBeTruthy();
    expect(screen.getByText('Look at the bottom of the TV screen.')).toBeTruthy();
  });

  it('grants with the code once its last character is typed', () => {
    const { container, onGrant } = show();

    type(container, 'k7qmr');

    expect(onGrant).toHaveBeenCalledWith(SALON, 'K7QMR');
  });

  it('says why a typed code was refused', async () => {
    const { container } = show('checkWrong');

    type(container, 'K7QMX');

    expect(await screen.findByText('Wrong code. Read it off the TV again.')).toBeTruthy();
    expect(screen.queryByText('Look at the bottom of the TV screen.')).toBeNull();
  });

  it('hands a cancel to the screen', () => {
    const { onCancel } = show();

    fireEvent.click(screen.getByText('Cancel'));

    expect(onCancel).toHaveBeenCalledOnce();
  });
});
