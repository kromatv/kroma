import { UserId } from '@kromatv/client/accounts';
import { FlagsProvider } from '@kromatv/core/react';
import { I18nProvider, PreviewClipsProvider } from '@kromatv/ui';
import { choose, createInputTestHost, onScreen, press } from '@kromatv/ui/testing';
import { Select } from '@kromatv/ui/kit';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ClipModeSelect } from './clip-mode-select.component';
import { ClipSoundButton } from './clip-sound-button.component';

const host = createInputTestHost();
const ADA = { id: UserId.parse('ada'), audioLanguage: null };

const show = () =>
  host.render(
    onScreen(
      <I18nProvider locale="en">
        <FlagsProvider value={{ previewClips: true }}>
          <PreviewClipsProvider user={ADA} av1={false} first="silent">
            <ClipModeSelect>
              <Select.Trigger />
            </ClipModeSelect>
            <ClipSoundButton />
          </PreviewClipsProvider>
        </FlagsProvider>
      </I18nProvider>,
    ),
  );

const chosen = () => screen.getByRole('combobox').getAttribute('aria-label');

describe('how the preview clips play', () => {
  it('is said by the list and changed by the button over the clip', () => {
    show();
    expect(chosen()).toBe('Preview clips: Without sound');

    press("Play the clip's sound");

    expect(chosen()).toBe('Preview clips: With sound');
    press('Mute the clip');
    expect(chosen()).toBe('Preview clips: Without sound');
  });

  it('is picked from the list', async () => {
    show();

    choose(/Preview clips/, 'Off');

    await waitFor(() => expect(chosen()).toBe('Preview clips: Off'));
  });
});
