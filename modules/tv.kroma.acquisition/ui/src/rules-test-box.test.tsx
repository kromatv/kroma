// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { evaluation } from './rules.fixtures';
import { RulesTestBox } from './rules-test-box.component';
import { fieldOf, fill, isHeld, onStage, pressButton } from './stage.fixture';

const TEST = 'POST /acquisition/rules/test';

const FACTS = {
  name: 'Show.S01E02.VFF.1080p-GRP',
  group: 'GRP',
  languages: { original: false, explicit: [] },
  revision: 1,
};

const TAKEN = {
  profileId: 'p1',
  profileName: 'Living room',
  evaluation: {
    ...evaluation('webdl-1080p', 0, 250),
    formats: [{ id: 'vff', name: 'VFF', score: 250 }],
  },
};

const REFUSED = {
  profileId: 'p2',
  profileName: 'Bedroom',
  evaluation: evaluation('webdl-720p', null),
  refusal: { rule: 'someRule' },
};

const openBox = (answers: Answers = { [TEST]: { facts: FACTS, profiles: [TAKEN, REFUSED] } }) =>
  onStage(<RulesTestBox />, answers);

describe('trying a release name against the rules', () => {
  it('waits for a name', () => {
    const { requests } = openBox();

    fireEvent.keyDown(fieldOf('acq.testName'), { key: 'Enter' });

    expect(isHeld('acq.testRun')).toBe(true);
    expect(requests).toEqual([]);
  });

  it('sends the name and the language of the title, without the blanks around them', async () => {
    const { requests } = openBox();
    fill('acq.testName', ' Show.S01E02.VFF.1080p-GRP ');
    fill('acq.testOriginal', ' en ');

    pressButton('acq.testRun');

    await screen.findByText('Living room');
    expect(requests).toEqual([
      { route: TEST, body: { name: 'Show.S01E02.VFF.1080p-GRP', original: 'en' } },
    ]);
  });

  it('sends no language when none was typed, on Enter too', async () => {
    const { requests } = openBox();
    fill('acq.testName', 'Film.1080p');

    fireEvent.keyDown(fieldOf('acq.testName'), { key: 'Enter' });

    await screen.findByText('Living room');
    expect(requests.map((sent) => sent.body)).toEqual([{ name: 'Film.1080p', original: null }]);
  });

  it('sends one name at a time, on Enter too', async () => {
    const { requests } = openBox();
    fill('acq.testName', 'Film.1080p');
    pressButton('acq.testRun');

    fireEvent.keyDown(fieldOf('acq.testName'), { key: 'Enter' });

    await screen.findByText('Living room');
    expect(requests).toHaveLength(1);
  });

  it('says what each profile would do with it', async () => {
    openBox();
    fill('acq.testName', 'Film.1080p');

    pressButton('acq.testRun');

    expect(await screen.findByText('GRP')).toBeTruthy();
    expect(screen.getByText('acq.testWouldTake')).toBeTruthy();
    expect(screen.getByText(/^acq\.testRefusedBy/)).toBeTruthy();
    expect(screen.getByText('VFF')).toBeTruthy();
    expect(screen.getByText('acq.testNoFormats')).toBeTruthy();
  });

  it('says why it could not, and can be run again', async () => {
    openBox({ [TEST]: new Error('the module is starting') });
    fill('acq.testName', 'Film.1080p');

    pressButton('acq.testRun');

    expect(await screen.findByText('the module is starting')).toBeTruthy();
    await waitFor(() => expect(isHeld('acq.testRun')).toBe(false));
  });

  it('clears the last result when the next try fails', async () => {
    const answers: Record<string, unknown> = { [TEST]: { facts: FACTS, profiles: [TAKEN] } };
    openBox(answers);
    fill('acq.testName', 'Film.1080p');
    pressButton('acq.testRun');
    await screen.findByText('Living room');
    answers[TEST] = new Error('the module is starting');

    pressButton('acq.testRun');

    expect(await screen.findByText('the module is starting')).toBeTruthy();
    expect(screen.queryByText('Living room')).toBeNull();
  });
});
