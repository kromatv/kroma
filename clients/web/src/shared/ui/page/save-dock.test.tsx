// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SaveDock } from './save-dock.component';

const inputHost = createInputTestHost();

function show(over: Partial<ComponentProps<typeof SaveDock>> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  inputHost.render(
    <I18nProvider locale="en">
      <SaveDock
        dirty
        status="idle"
        error={null}
        savedLabel="Profile saved"
        onSave={onSave}
        onCancel={onCancel}
        {...over}
      />
    </I18nProvider>,
  );
  return { onSave, onCancel };
}

const disabled = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';

beforeEach(() => {
  inputHost.clearPressGuard();
});
afterEach(cleanup);

it('stays away while there is nothing to save', () => {
  show({ dirty: false });

  expect(screen.queryByRole('button')).toBeNull();
});

it('says a change is not saved yet and offers to save or drop it', () => {
  const { onSave, onCancel } = show();

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(screen.getByText('Unsaved changes')).toBeTruthy();
  expect(onSave).toHaveBeenCalledOnce();
  expect(onCancel).toHaveBeenCalledOnce();
});

it('keeps Save off for a change that cannot be saved', () => {
  show({ canSave: false });

  expect(disabled('Save')).toBe(true);
  expect(disabled('Cancel')).toBe(false);
});

it('takes no second press while a save is in flight', () => {
  const { onSave } = show({ status: 'saving' });

  fireEvent.click(screen.getByRole('button', { name: 'Saving…' }));

  expect(onSave).not.toHaveBeenCalled();
  expect(disabled('Cancel')).toBe(true);
});

it('says the save went through, with nothing left to drop or to save', () => {
  show({ dirty: false, status: 'saved' });

  expect(screen.getByText('Profile saved')).toBeTruthy();
  expect(disabled('Save')).toBe(true);
  expect(disabled('Cancel')).toBe(true);
});

it('gives the reason a save was refused and lets it be tried again', () => {
  show({ status: 'error', error: 'That name is taken' });

  expect(screen.getByText('That name is taken')).toBeTruthy();
  expect(disabled('Save')).toBe(false);
});
