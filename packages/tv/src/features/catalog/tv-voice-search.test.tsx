// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VoiceSearchBackend, VoiceSessionProps } from '#tv/shared/search/voice-search';
import { whenAvailable } from '#tv/shared/search/when-available';

import { TvVoiceSearch } from '#tv/features/catalog/tv-voice-search.component';

const inputHost = createInputTestHost();

// Kit controls are spatial-navigator nodes, and a node needs a navigator scope.
const render = (ui: ReactElement) => inputHost.render(onScreen(ui));

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function fakeBackend(session: (props: VoiceSessionProps) => void = () => {}): VoiceSearchBackend {
  return {
    available: () => true,
    Session: (props: VoiceSessionProps) => {
      session(props);
      return null;
    },
  };
}

const withI18n = (ui: ReactElement) => render(<I18nProvider locale="fr">{ui}</I18nProvider>);

describe('voiceSearchBackend', () => {
  it('is null until a shell registers one', () => {
    expect(whenAvailable()).toBeNull();
  });

  it('hides a backend that reports itself unavailable', () => {
    expect(whenAvailable({ ...fakeBackend(), available: () => false })).toBeNull();
  });

  it('treats a throwing probe as no capability at all', () => {
    const backend = {
      ...fakeBackend(),
      available: () => {
        throw new Error('native module blew up');
      },
    };
    expect(whenAvailable(backend)).toBeNull();
  });

  it('returns the backend once it is available', () => {
    const backend = fakeBackend();
    expect(whenAvailable(backend)).toBe(backend);
  });
});

describe('TvVoiceSearch', () => {
  it('tells a listening user to speak', () => {
    withI18n(<TvVoiceSearch backend={fakeBackend()} onText={() => {}} onDone={() => {}} />);
    expect(screen.getByText('Parlez maintenant…')).toBeTruthy();
  });

  it('pushes every partial transcript into the query and shows it', () => {
    const onText = vi.fn();
    let heard: ((text: string) => void) | null = null;
    const backend = fakeBackend(({ onText: hear }) => {
      heard = hear;
    });
    withI18n(<TvVoiceSearch backend={backend} onText={onText} onDone={() => {}} />);

    act(() => {
      heard?.('blade');
      heard?.('blade runner');
    });

    expect(onText).toHaveBeenLastCalledWith('blade runner');
    expect(screen.getByText('blade runner')).toBeTruthy();
  });

  it('hands the session the app locale', () => {
    const seen = vi.fn();
    withI18n(<TvVoiceSearch backend={fakeBackend(seen)} onText={() => {}} onDone={() => {}} />);
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ locale: 'fr' }));
  });

  it('closes on cancel', () => {
    const onDone = vi.fn();
    withI18n(<TvVoiceSearch backend={fakeBackend()} onText={() => {}} onDone={onDone} />);
    // The panel arms the press guard as it opens, so a test press must clear it.
    inputHost.clearPressGuard();
    fireEvent.click(screen.getByText('Annuler'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
