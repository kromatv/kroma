// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TitleRulesView } from './judgement-schemas';
import { MonitoringPanel } from './monitoring-panel.component';
import { evaluation, profile, rules } from './rules.fixtures';
import { onStage, openSelect, pick, press, pressButton } from './stage.fixture';

const RULES = 'GET /acquisition/rules';
const TITLE = 'GET /acquisition/titles/movie/603';
const SET = 'PUT /acquisition/titles/movie/603/profile';

const MAIN = profile({ name: 'Main' });
const KEEP = profile({ id: 'keep', name: 'Keep', upgradesAllowed: false });

const view = (over: Partial<TitleRulesView> = {}): TitleRulesView => ({
  profileId: 'default',
  profileName: 'Main',
  customProfile: false,
  cutoffUnmet: true,
  files: [
    {
      fileId: 'f1',
      relPath: 'Matrix.mkv',
      evaluation: evaluation('webdl-720p', 2),
      belowTarget: true,
    },
  ],
  ...over,
});

const PANEL = <MonitoringPanel kind="movie" tmdbId={603} title="The Matrix" monitored />;

const openPanel = (answers: Answers = {}) =>
  onStage(PANEL, {
    [RULES]: rules({ profiles: [MAIN, KEEP] }),
    [TITLE]: view(),
    ...answers,
  });

const goalShown = () => screen.findByText('acq.goal.eyebrow');

const IMPROVE = /acq\.improve/;

describe('the quality of a monitored title', () => {
  it('names its goal, and offers to search again for a file that falls short', async () => {
    openPanel();

    await goalShown();

    expect(screen.queryByText('acq.goal.keep')).toBeNull();
    expect(screen.getByText('Matrix.mkv')).toBeTruthy();
    expect(screen.getByRole('button', { name: IMPROVE })).toBeTruthy();
  });

  it('offers no search once every file reached the goal', async () => {
    const [file] = view().files;
    openPanel({ [TITLE]: view({ files: file ? [{ ...file, belowTarget: false }] : [] }) });

    await goalShown();

    expect(screen.queryByRole('button', { name: IMPROVE })).toBeNull();
  });

  it('keeps the first file under a profile that never upgrades', async () => {
    openPanel({ [TITLE]: view({ profileId: 'keep', customProfile: true }) });

    expect(await screen.findByText('acq.goal.keep')).toBeTruthy();
    expect(screen.getByText('acq.goal.keepHint')).toBeTruthy();
    expect(screen.queryByRole('button', { name: IMPROVE })).toBeNull();
  });

  it('says why it could not be read, and reads it again', async () => {
    const answers: Record<string, unknown> = {
      [RULES]: rules({ profiles: [MAIN] }),
      [TITLE]: new Error('no such title'),
    };
    onStage(PANEL, answers);
    await screen.findByText('no such title');
    expect(screen.getByText('acq.titleRulesFailed')).toBeTruthy();
    answers[TITLE] = view();

    pressButton('error.retry');

    expect(await goalShown()).toBeTruthy();
  });
});

describe('the profiles the quality of a title is read against', () => {
  it('say why they could not be read, and are read again', async () => {
    const answers: Record<string, unknown> = {
      [RULES]: new Error('the module is starting'),
      [TITLE]: view(),
    };
    onStage(PANEL, answers);
    await screen.findByText('the module is starting');
    expect(screen.getByText('Matrix.mkv')).toBeTruthy();
    answers[RULES] = rules({ profiles: [MAIN] });

    pressButton('error.retry');

    expect(await goalShown()).toBeTruthy();
    expect(screen.queryByText('acq.titleRulesFailed')).toBeNull();
  });
});

describe('the profile of a monitored title', () => {
  it('follows the default one, which it names', async () => {
    openPanel();
    await goalShown();

    const options = openSelect('acq.colProfile');

    expect(options).toHaveLength(3);
    expect(options[0]).toContain('acq.profileFollowsDefault');
    expect(options[0]).toContain('Main');
  });

  it('names no default one when the server lost it', async () => {
    openPanel({ [RULES]: rules({ profiles: [MAIN, KEEP], defaultProfile: 'gone' }) });
    await goalShown();

    const [follows] = openSelect('acq.colProfile');

    expect(follows).toBe('acq.profileFollowsDefault');
  });

  it('becomes the one picked, and the title is read again', async () => {
    const { requests } = openPanel({ [SET]: { ok: true } });
    await goalShown();

    pick('acq.colProfile', 'Keep');

    expect(await screen.findByText('acq.profileChanged')).toBeTruthy();
    expect(requests.find((sent) => sent.route === SET)?.body).toEqual({ profileId: 'keep' });
    expect(requests.filter((sent) => sent.route === TITLE)).toHaveLength(2);
  });

  it('goes back to the default one', async () => {
    const { requests } = openPanel({
      [SET]: { ok: true },
      [TITLE]: view({ profileId: 'keep', customProfile: true }),
    });
    await goalShown();
    openSelect('acq.colProfile');

    press(screen.getByRole('option', { name: /acq\.profileFollowsDefault/ }));

    await waitFor(() =>
      expect(requests.find((sent) => sent.route === SET)?.body).toEqual({ profileId: null }),
    );
  });

  it('says why it could not be changed', async () => {
    openPanel({ [SET]: new Error('no such profile') });
    await goalShown();

    pick('acq.colProfile', 'Keep');

    expect(await screen.findByText('no such profile')).toBeTruthy();
  });
});
