// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfilesView } from './profiles-view.component';
import { profile, rules } from './rules.fixtures';
import type { RulesView } from './rules-schemas';
import { chooseIn, onStage, press, pressButton, fieldOf } from './stage.fixture';

const MAIN = profile({ name: 'Main' });
const SPARE = profile({ id: 'spare', name: 'Spare', upgradesAllowed: false, cutoff: 'webdl-720p' });

function openProfiles(answers: Answers = {}, over: Partial<RulesView> = {}) {
  const onSaved = vi.fn(() => Promise.resolve());
  const shown = rules({ profiles: [MAIN, SPARE], ...over });
  const stage = onStage(<ProfilesView rules={shown} onSaved={onSaved} />, answers);
  return { ...stage, onSaved };
}

const menuOf = (name: string) => `acq.profileActionsOf {"name":"${name}"}`;

const actionsOf = (name: string) => {
  pressButton(menuOf(name));
  return screen.getAllByRole('menuitem').map((item) => item.textContent);
};

describe('the list of quality profiles', () => {
  it('says how many qualities each accepts and where its upgrades stop', () => {
    openProfiles();

    expect(screen.getByText('acq.allowedCount {"count":4}')).toBeTruthy();
    expect(screen.getByText('WEB-DL 1080p')).toBeTruthy();
    expect(screen.getByText('WEB-DL 720p')).toBeTruthy();
  });

  it('says which one never upgrades, and which one is the default', () => {
    openProfiles();

    expect(screen.getByText('acq.allowedCount {"count":4} · acq.upgradesOffShort')).toBeTruthy();
    expect(screen.getAllByText('acq.profileDefault')).toHaveLength(1);
  });

  it('offers neither to delete the default one nor to make it the default again', () => {
    openProfiles();

    expect(actionsOf('Main')).toEqual(['acq.profileEdit', 'acq.profileDuplicate']);
  });

  it('offers both on any other one', () => {
    openProfiles();

    expect(actionsOf('Spare')).toEqual([
      'acq.profileEdit',
      'acq.profileDuplicate',
      'acq.profileMakeDefault',
      'common.delete',
    ]);
  });
});

describe('opening a quality profile', () => {
  it('edits the one whose row is pressed', () => {
    openProfiles();

    press(screen.getByText('Spare'));

    expect(screen.getByRole('heading', { name: 'acq.profileEdit' })).toBeTruthy();
    expect(fieldOf('acq.profileName').value).toBe('Spare');
  });

  it('edits the one picked in its menu', () => {
    openProfiles();

    chooseIn(menuOf('Spare'), 'acq.profileEdit');

    expect(screen.getByRole('heading', { name: 'acq.profileEdit' })).toBeTruthy();
    expect(fieldOf('acq.profileName').value).toBe('Spare');
  });

  it('closes on cancel and saves nothing', () => {
    const { requests } = openProfiles();
    press(screen.getByText('Spare'));

    pressButton('common.cancel');

    expect(screen.queryByLabelText('acq.profileName')).toBeNull();
    expect(requests).toEqual([]);
  });
});

describe('adding a quality profile', () => {
  it('starts from the default one, under an id of its own', async () => {
    const id = 'acq-profilenewname';
    const { requests, onSaved } = openProfiles(
      { [`PUT /acquisition/profiles/${id}`]: { ok: true } },
      { defaultProfile: 'spare' },
    );
    pressButton('acq.profileNewTitle');
    expect(screen.getByRole('heading', { name: 'acq.profileNewTitle' })).toBeTruthy();

    pressButton('common.save');

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests).toEqual([
      {
        route: `PUT /acquisition/profiles/${id}`,
        body: { ...SPARE, id, name: 'acq.profileNewName' },
      },
    ]);
  });

  it('starts from the first one when the default one is gone', () => {
    openProfiles({}, { profiles: [profile({ mustContain: ['VFF'] })], defaultProfile: 'gone' });
    pressButton('acq.profileNewTitle');

    press(screen.getByRole('radio', { name: 'acq.profileRules' }));

    expect(fieldOf('acq.mustContain').value).toBe('VFF');
  });

  it('opens nothing when there is none to start from', () => {
    openProfiles({}, { profiles: [] });

    pressButton('acq.profileNewTitle');

    expect(screen.queryByLabelText('acq.profileName')).toBeNull();
  });

  it('copies the one picked, under a name that says so', () => {
    openProfiles();

    chooseIn(menuOf('Spare'), 'acq.profileDuplicate');

    expect(screen.getByRole('heading', { name: 'acq.profileNewTitle' })).toBeTruthy();
    expect(fieldOf('acq.profileName').value).toBe('acq.profileCopyName {"name":"Spare"}');
  });
});

describe('making a quality profile the default', () => {
  const SET = 'PUT /acquisition/default-profile';

  it('sends its id and reads the rules again', async () => {
    const { requests, onSaved } = openProfiles({ [SET]: { ok: true } });

    chooseIn(menuOf('Spare'), 'acq.profileMakeDefault');

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests).toEqual([{ route: SET, body: { id: 'spare' } }]);
  });

  it('says why it could not', async () => {
    const { onSaved } = openProfiles({ [SET]: new Error('no such profile') });

    chooseIn(menuOf('Spare'), 'acq.profileMakeDefault');

    expect(await screen.findByText('no such profile')).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('deleting a quality profile', () => {
  const DELETE = 'DELETE /acquisition/profiles/spare';
  const QUESTION = 'acq.profileDeleteTitle {"name":"Spare"}';

  it('asks first, then deletes it and reads the rules again', async () => {
    const { requests, onSaved } = openProfiles({ [DELETE]: { ok: true } });
    chooseIn(menuOf('Spare'), 'common.delete');
    await screen.findByText(QUESTION);
    expect(screen.getByText('acq.profileDeleteHint')).toBeTruthy();

    pressButton('common.delete');

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests.map((sent) => sent.route)).toEqual([DELETE]);
  });

  it('leaves it alone when the answer is no', async () => {
    const { requests } = openProfiles({ [DELETE]: { ok: true } });
    chooseIn(menuOf('Spare'), 'common.delete');
    await screen.findByText(QUESTION);

    pressButton('common.cancel');

    await waitFor(() => expect(screen.queryByText(QUESTION)).toBeNull());
    expect(requests).toEqual([]);
  });

  it('says why it could not', async () => {
    const { onSaved } = openProfiles({ [DELETE]: new Error('still in use') });
    chooseIn(menuOf('Spare'), 'common.delete');
    await screen.findByText(QUESTION);

    pressButton('common.delete');

    expect(await screen.findByText('still in use')).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
