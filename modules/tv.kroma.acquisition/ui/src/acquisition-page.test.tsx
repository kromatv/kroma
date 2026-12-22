// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AcquisitionPage from './acquisition-page.component';
import { rules } from './rules.fixtures';
import { onStage, pick, pressButton, pressSegment } from './stage.fixture';

const RULES = 'GET /acquisition/rules';

const openPage = (answers: Answers = {}, permissions: readonly string[] = ['settings.manage']) =>
  onStage(<AcquisitionPage />, { [RULES]: rules(), ...answers }, permissions);

beforeEach(() => windowWidth(1200));

afterEach(() => windowWidth(0));

describe('the acquisition page', () => {
  it('is closed to an account that does not manage the settings', () => {
    const { requests } = openPage({}, []);

    expect(screen.getByText('modules.accessDenied')).toBeTruthy();
    expect(requests).toEqual([]);
  });

  it('opens on the settings', () => {
    const { requests } = openPage();

    expect(screen.getByText('admin.pageAcquisition')).toBeTruthy();
    expect(requests.map((sent) => sent.route)).toEqual(['GET /admin/settings?view=acquisition']);
  });

  it.each([
    ['acq.tabProfiles', 'acq.profileNewTitle'],
    ['acq.tabFormats', 'acq.formatNew'],
    ['acq.tabSizes', 'acq.defaultRuntime'],
    ['acq.tabTrial', 'acq.testRun'],
  ])('shows %s once picked', async (tab, sign) => {
    openPage();

    pressSegment(tab);

    expect((await screen.findAllByLabelText(sign)).length).toBeGreaterThan(0);
  });

  it('shows the blocklist once picked', async () => {
    openPage({ 'GET /acquisition/blocklist': [] });

    pressSegment('acq.tabBlocklist');

    expect(await screen.findByText('acq.blocklistEmpty')).toBeTruthy();
  });

  it('offers the same tabs as a list on a narrow screen', async () => {
    windowWidth(0);
    openPage();

    pick('acq.tabs', 'acq.tabTrial');

    expect(await screen.findByRole('button', { name: 'acq.testRun' })).toBeTruthy();
  });

  it('says why the rules could not be read, and reads them again', async () => {
    const answers: Record<string, unknown> = { [RULES]: new Error('the module is starting') };
    onStage(<AcquisitionPage />, answers, ['settings.manage']);
    pressSegment('acq.tabProfiles');
    await screen.findByText(/the module is starting/);
    answers[RULES] = rules();

    pressButton('error.retry');

    expect(await screen.findByRole('button', { name: 'acq.profileNewTitle' })).toBeTruthy();
  });
});
