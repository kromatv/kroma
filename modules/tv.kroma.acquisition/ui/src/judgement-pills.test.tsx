// @vitest-environment jsdom
import { declared } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FlagBadges, FormatPills, QualityPill, ScorePill } from './judgement-pills.component';
import { onStage } from './stage.fixture';

const ink = (text: string) => declared(screen.getByText(text), 'color');

describe('a score', () => {
  it('carries its sign, a zero included', () => {
    onStage(
      <>
        <ScorePill score={120} />
        <ScorePill score={0} />
        <ScorePill score={-40} />
      </>,
    );

    expect(screen.getByText('+120')).toBeTruthy();
    expect(screen.getByText('+0')).toBeTruthy();
    expect(screen.getByText('-40')).toBeTruthy();
  });

  it('is painted by its sign', () => {
    onStage(
      <>
        <ScorePill score={120} />
        <ScorePill score={0} />
        <ScorePill score={-40} />
      </>,
    );

    expect(new Set([ink('+120'), ink('+0'), ink('-40')]).size).toBe(3);
  });
});

describe('a quality', () => {
  it('is named the way a person reads it', () => {
    onStage(<QualityPill quality="webdl-1080p" />);

    expect(screen.getByText('WEB-DL 1080p')).toBeTruthy();
  });

  it('stands out when the profile refuses it', () => {
    onStage(
      <>
        <QualityPill quality="webdl-1080p" />
        <QualityPill quality="webdl-720p" allowed={false} />
      </>,
    );

    expect(ink('WEB-DL 720p')).not.toBe(ink('WEB-DL 1080p'));
  });
});

describe('the formats a release matched', () => {
  it('show with their score, and without the ones worth nothing', () => {
    const formats = [
      { name: 'VFF', score: 80 },
      { name: 'WEB', score: 0 },
      { name: 'CAM', score: -500 },
    ];

    onStage(<FormatPills formats={formats} />);

    expect(screen.getByText('VFF')).toBeTruthy();
    expect(screen.queryByText('WEB')).toBeNull();
    expect(ink('+80')).not.toBe(ink('-500'));
  });

  it('take no room when none is scored', () => {
    onStage(<FormatPills formats={[{ name: 'WEB', score: 0 }]} />);

    expect(document.body.textContent).toBe('');
  });
});

describe('the flags of a tracker', () => {
  it('show as one badge each', () => {
    onStage(<FlagBadges flags={['freeleech', 'internal']} />);

    expect(screen.getByText('acq.flag.freeleech')).toBeTruthy();
    expect(screen.getByText('acq.flag.internal')).toBeTruthy();
  });

  it('take no room when there is none', () => {
    onStage(<FlagBadges flags={[]} />);

    expect(document.body.textContent).toBe('');
  });
});
