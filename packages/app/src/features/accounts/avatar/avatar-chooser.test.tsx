// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AvatarChooser, type AvatarChooserProps } from './avatar-chooser.component';
import { AvatarServer, layAvatarsOut } from './avatars.fixture';

const inputHost = createInputTestHost();

const onChoose = vi.fn<AvatarChooserProps['onChoose']>();
const onOwnPhoto = vi.fn();
const onClose = vi.fn();

const LEO = { name: 'Leo', avatarUrl: '/api/avatars/wink.webp' };

type Server = Parameters<typeof AvatarServer>[0]['answer'];

function open(wearer: AvatarChooserProps['wearer'] = LEO, answer?: Server) {
  inputHost.render(
    <AvatarServer answer={answer}>
      <I18nProvider locale="en">
        <AvatarChooser
          wearer={wearer}
          onChoose={onChoose}
          onOwnPhoto={onOwnPhoto}
          onClose={onClose}
        />
      </I18nProvider>
    </AvatarServer>,
  );
}

async function openLaidOut(wearer?: AvatarChooserProps['wearer']) {
  open(wearer);
  await layAvatarsOut();
}

const checked = () =>
  screen
    .getAllByRole('radio')
    .filter((avatar) => avatar.getAttribute('aria-checked') === 'true')
    .map((avatar) => avatar.getAttribute('aria-label'));

const pictures = () => [...document.querySelectorAll('img')].map((image) => image.src);

async function press(name: string, role = 'button') {
  inputHost.clearPressGuard();
  await act(async () => fireEvent.click(screen.getByRole(role, { name })));
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('the avatars a person chooses from', () => {
  it('come row by row, with the one worn checked', async () => {
    await openLaidOut();

    expect(screen.getByText('Say hello')).toBeTruthy();
    expect(screen.getByText('Party')).toBeTruthy();
    expect(checked()).toEqual(['Say hello, 2']);
  });

  it('leave none checked for a person who wears a photo', async () => {
    await openLaidOut({ name: 'Leo', avatarUrl: '/api/images/leo.webp' });

    expect(checked()).toEqual([]);
  });

  it('are said to be missing when the server cannot list them', async () => {
    open(LEO, () => Response.json({ error: 'gone' }, { status: 404 }));

    expect(await screen.findByText('The pictures could not be loaded')).toBeTruthy();
  });
});

describe('choosing one', () => {
  it('keeps the avatar picked and closes', async () => {
    await openLaidOut();

    await press('Party, 1', 'radio');
    await press('Save');

    expect(onChoose).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'disco', url: '/api/avatars/disco.webp' }),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows it large and moving over the rows before it is kept', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await openLaidOut({ name: 'Leo' });

    await press('Party, 1', 'radio');

    expect(pictures().filter((src) => src.endsWith('/api/avatars/disco.avif'))).toHaveLength(2);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('has nothing to save until another one is picked', async () => {
    await openLaidOut();

    await press('Save');

    expect(onChoose).not.toHaveBeenCalled();
  });

  it('stays open and says so when it could not be kept', async () => {
    onChoose.mockRejectedValue(new Error('offline'));
    await openLaidOut();

    await press('Party, 1', 'radio');
    await press('Save');

    expect(await screen.findByText("Couldn't save")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('gives way to a photo of their own', async () => {
    await openLaidOut();

    await press('Use my own photo');

    expect(onOwnPhoto).toHaveBeenCalledOnce();
  });
});
