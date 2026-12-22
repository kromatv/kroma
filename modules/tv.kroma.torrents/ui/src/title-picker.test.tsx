// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aCandidate, candidatesOf } from './manual-grab.fixture';
import { fill, mount, open, press, settle } from './module-stage.fixture';
import { TitlePicker } from './title-picker.component';

const DUNE = 'GET /downloads/candidates?q=Dune&kind=movie';
const HEAT = 'GET /downloads/candidates?q=Heat&kind=movie';

type PickerProps = Parameters<typeof TitlePicker>[0];

function Picker(props: Readonly<Partial<PickerProps>>) {
  return (
    <TitlePicker initialQuery="Dune" kind="movie" year={null} onPick={() => undefined} {...props} />
  );
}

function picker(props: Partial<PickerProps> = {}, answers: Answers = {}) {
  return open(<Picker {...props} />, { answers });
}

const searchField = () => screen.getByLabelText('downloads.linkSearchLabel', { selector: 'input' });

afterEach(cleanup);

describe('the title picker', () => {
  it('searches the words it opened on', async () => {
    const picked: number[] = [];
    await picker(
      { onPick: ({ tmdbId }) => picked.push(tmdbId) },
      { [DUNE]: candidatesOf([aCandidate()]) },
    );

    await press('downloads.linkPick');

    expect(screen.getByText('Dune (2021)')).toBeTruthy();
    expect(picked).toEqual([438631]);
  });

  it('narrows to the year it was handed', async () => {
    const host = await picker({ year: 2021 });

    expect(host.requests.map(({ route }) => route)).toEqual([`${DUNE}&year=2021`]);
  });

  it('holds the search back while it runs', () => {
    mount(<Picker />);

    expect(
      screen.getByRole('button', { name: 'downloads.linkSearch' }).getAttribute('aria-disabled'),
    ).toBe('true');
    expect(screen.queryByText('downloads.linkNoResults')).toBeNull();
  });

  it.each([
    ['found nothing', candidatesOf([])],
    ['failed', new Error('provider down')],
  ])('says there is no such title when the search %s', async (_how, answer) => {
    await picker({}, { [DUNE]: answer });

    expect(screen.getByText('downloads.linkNoResults')).toBeTruthy();
  });

  it.each(['button', 'keyboard'])('searches other words from the %s', async (from) => {
    await picker({}, { [HEAT]: candidatesOf([aCandidate({ title: 'Heat', year: 1995 })]) });

    fill('downloads.linkSearchLabel', ' Heat ');
    if (from === 'button') {
      await press('downloads.linkSearch');
    } else {
      fireEvent.keyDown(searchField(), { key: 'Enter' });
      await settle();
    }

    expect(screen.getByText('Heat (1995)')).toBeTruthy();
  });

  it('asks again for the same words', async () => {
    const host = await picker({}, { [DUNE]: candidatesOf([aCandidate()]) });

    await press('downloads.linkSearch');

    expect(host.requests.map(({ route }) => route)).toEqual([DUNE, DUNE]);
    expect(screen.getByText('Dune (2021)')).toBeTruthy();
  });

  it('asks nothing for blanks', async () => {
    const host = await picker({ initialQuery: ' ' });

    await press('downloads.linkSearch');

    expect(host.requests).toEqual([]);
    expect(screen.queryByText('downloads.linkNoResults')).toBeNull();
  });
});
