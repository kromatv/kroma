// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileEditor } from './profile-editor.component';
import { customFormat, profile } from './rules.fixtures';
import { fill, isHeld, onStage, press, pressButton, pressSegment, fieldOf } from './stage.fixture';

const SAVE = 'PUT /acquisition/profiles/default';

function openEditor(answers: Answers = { [SAVE]: { ok: true } }) {
  const onClose = vi.fn();
  const onSaved = vi.fn(() => Promise.resolve());
  const stage = onStage(
    <ProfileEditor
      profile={profile()}
      formats={[customFormat()]}
      onClose={onClose}
      onSaved={onSaved}
    />,
    answers,
  );
  return { ...stage, onClose, onSaved };
}

describe('the editor of a quality profile', () => {
  it('opens on the qualities the profile accepts', () => {
    openEditor();

    expect(screen.getByRole('heading', { name: 'acq.profileEdit' })).toBeTruthy();
    expect(screen.getByText('acq.ladderHint')).toBeTruthy();
    expect(fieldOf('acq.profileName').value).toBe('Par defaut');
  });

  it('saves what was changed on every tab at once', async () => {
    const { requests, onClose } = openEditor();
    fill('acq.profileName', '  Living room ');
    press(screen.getByRole('checkbox', { name: 'acq.tierAllowedOf {"name":"WEB-DL 720p"}' }));
    pressSegment('acq.tabFormats');
    fill('acq.scoreOf {"name":"VFF"}', '250');
    pressSegment('acq.profileRules');
    fill('acq.minSeeders', '3');

    pressButton('common.save');

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const [remux, web, small] = profile().tiers;
    expect(requests).toEqual([
      {
        route: SAVE,
        body: {
          ...profile(),
          name: 'Living room',
          tiers: [remux, web, { ...small, allowed: false }],
          formatScores: { hevc: 400, vff: 250 },
          minSeeders: 3,
        },
      },
    ]);
  });

  it('says the profile was saved once the rules were read again', async () => {
    const { onSaved } = openEditor();
    fill('acq.profileName', ' Living room ');

    pressButton('common.save');

    expect(await screen.findByText('acq.profileSaved {"name":"Living room"}')).toBeTruthy();
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('refuses a name left blank', () => {
    openEditor();
    expect(isHeld('common.save')).toBe(false);

    fill('acq.profileName', '   ');

    expect(isHeld('common.save')).toBe(true);
  });

  it('stays open on what was typed and says why the save was refused', async () => {
    const { onClose, onSaved } = openEditor({ [SAVE]: new Error('no quality is accepted') });
    fill('acq.profileName', 'Living room');

    pressButton('common.save');

    expect(await screen.findByText('no quality is accepted')).toBeTruthy();
    expect(fieldOf('acq.profileName').value).toBe('Living room');
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('says the save failed when the server gives no reason', async () => {
    openEditor({ [SAVE]: new Error('') });

    pressButton('common.save');

    expect(await screen.findByText('requests.actionFailed')).toBeTruthy();
  });

  it('sends nothing on cancel', () => {
    const { requests, onClose } = openEditor();
    fill('acq.profileName', 'Living room');

    pressButton('common.cancel');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(requests).toEqual([]);
  });
});
