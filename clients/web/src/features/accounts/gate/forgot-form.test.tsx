// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from '../accounts-stage.fixture';
import { ForgotForm } from './forgot-form.component';

const onSubmit = vi.fn();

function show({ busy }: { busy: boolean } = { busy: false }) {
  return showPage(
    <ForgotForm
      initialIdentifier=""
      busy={busy}
      sent={false}
      onBack={vi.fn()}
      onSubmit={onSubmit}
    />,
  );
}

const enter = () => fireEvent.submit(screen.getByLabelText('Email or username'));

afterEach(() => vi.clearAllMocks());

describe('the forgotten password form', () => {
  it('sends the name without its spaces when it is entered', async () => {
    await show();
    type('Email or username', ' ana ');

    const left = enter();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('ana');
    expect(left).toBe(false);
  });

  it('sends nothing while no name is typed', async () => {
    await show();
    type('Email or username', '  ');

    enter();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Notify the owner' }).getAttribute('aria-disabled'),
    ).toBe('true');
  });

  it('holds its button while the request is on its way', async () => {
    await show({ busy: true });
    type('Email or username', 'ana');

    expect(screen.getByRole('button', { name: /Loading/ }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });
});
