// @vitest-environment jsdom
import type { ScoredReleaseView } from '@kromatv/client/requests';
import { windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scoredRelease } from './release.fixture';
import { ReleaseCard } from './release-card.component';
import { isHeld, onStage, pressButton } from './stage.fixture';

const TITLE = 'Shogun.S01E01.1080p.WEB-DL';

function show(
  fields: Partial<ScoredReleaseView> = {},
  offer: { canGrab?: boolean; busy?: boolean; picked?: boolean } = {},
) {
  const release = scoredRelease(fields);
  const onGrab = vi.fn();
  onStage(
    <ReleaseCard
      release={release}
      picked={false}
      canGrab
      busy={false}
      onGrab={onGrab}
      {...offer}
    />,
  );
  return { release, onGrab };
}

afterEach(() => windowWidth(0));

describe.each([
  ['wide', 1200],
  ['narrow', 0],
])('a release on a %s screen', (_, width) => {
  beforeEach(() => windowWidth(width));

  it('says its name, its size, its seeders and its score', () => {
    show({ sizeBytes: 4_000_000_000, seeders: 42 });

    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByText(/format\.size\.gigabytes/)).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('+10')).toBeTruthy();
  });

  it('has no score once it was refused', () => {
    show({ score: null, rejected: 'too small' });

    expect(screen.queryByText('+10')).toBeNull();
    expect(screen.getByRole('button', { name: 'acq.grab.anyway' })).toBeTruthy();
  });

  it('is downloaded from its button', () => {
    const { release, onGrab } = show();

    pressButton('acq.grab.take');

    expect(onGrab).toHaveBeenCalledWith(release);
  });

  it('waits while another download starts', () => {
    show({}, { busy: true });

    expect(isHeld('acq.grab.take')).toBe(true);
  });

  it.each([
    ['nobody may download it', {}, { canGrab: false }],
    ['its indexer gave no link', { grabbable: false }, {}],
  ])('has no button when %s', (_reason, fields, offer) => {
    show(fields, offer);

    expect(screen.queryByRole('button', { name: 'acq.grab.take' })).toBeNull();
  });

  it('links to its page on the indexer when it has one', () => {
    const opened = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    show({ detailsUrl: 'https://indexer.test/1' });

    pressButton(`acq.openOnIndexer {"indexer":"Prowl"} : ${TITLE}`);

    expect(opened).toHaveBeenCalledExactlyOnceWith('https://indexer.test/1');
  });

  it('unfolds why it scored that much, and folds back', () => {
    show();

    pressButton(TITLE);
    expect(screen.getByText('acq.breakdownScore')).toBeTruthy();

    pressButton(TITLE);
    expect(screen.queryByText('acq.breakdownScore')).toBeNull();
  });
});
