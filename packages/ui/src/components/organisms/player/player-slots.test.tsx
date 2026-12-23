import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SUB_APPEARANCE } from './lib/subtitle-appearance';
import { Player } from './player.component';
import { NO_GEN, UP_NEXT } from './player.fixtures';
import { sortSlots } from './player-slots';

const noTile = () => null;

const report = () => Promise.resolve();

const textOf = (child: ReactNode) =>
  isValidElement<{ children: ReactNode }>(child) ? child.props.children : child;

describe('sortSlots', () => {
  it('gives each face its place, whatever the order they were written in', () => {
    const slots = sortSlots([
      <Player.Warning key="w">warning</Player.Warning>,
      <Player.Media key="m">media</Player.Media>,
      <Player.Title key="t">title</Player.Title>,
      <Player.Subtitle key="s">subtitle</Player.Subtitle>,
      <Player.Actions key="a">actions</Player.Actions>,
      <Player.Panel key="p">panel</Player.Panel>,
      <Player.Elsewhere key="e">elsewhere</Player.Elsewhere>,
    ]);

    const { media, title, subtitle, warning, actions, panel, elsewhere, rest } = slots;
    const drawn = [media, title, subtitle, warning, actions, panel, elsewhere].map(textOf);
    expect(drawn).toEqual([
      'media',
      'title',
      'subtitle',
      'warning',
      'actions',
      'panel',
      'elsewhere',
    ]);
    expect(rest).toEqual([]);
  });

  it('takes the props of each setting', () => {
    const onPlay = vi.fn();
    const offer = { id: 'o', title: 'Offer' };

    const slots = sortSlots([
      <Player.Transport key="t" tileAt={noTile} />,
      <Player.UpNext key="u" data={UP_NEXT} />,
      <Player.Credits key="c" onPlay={onPlay} />,
      <Player.PostPlay key="p" item={offer} />,
      <Player.SkipIntro key="s" active onSkip={onPlay} />,
      <Player.Resume key="r" at={90} />,
      <Player.Subtitles
        key="b"
        appearance={DEFAULT_SUB_APPEARANCE}
        onAppearanceChange={onPlay}
        gen={NO_GEN}
      />,
      <Player.Report key="x" onReport={report} />,
    ]);

    expect(slots).toMatchObject({
      transport: { tileAt: noTile },
      upNext: { data: UP_NEXT },
      credits: { onPlay },
      postPlay: { item: offer },
      skipIntro: { active: true, onSkip: onPlay },
      resume: { at: 90 },
      subtitles: { onAppearanceChange: onPlay, gen: NO_GEN },
      report: { onReport: report },
      rest: [],
    });
  });

  it('stands in for the parts left out with ones that do nothing', () => {
    const { transport, upNext, credits, postPlay, subtitles, ...others } = sortSlots(null);

    subtitles.onAppearanceChange({});
    subtitles.gen.onCancel('a');
    expect(transport.tileAt(0)).toBeNull();
    expect(upNext.data).toEqual({ nextEpisodes: [], recommendations: [] });
    expect([credits, postPlay]).toEqual([{}, { item: null }]);
    expect(subtitles.appearance).toBe(DEFAULT_SUB_APPEARANCE);
    expect(subtitles.gen).toMatchObject({ canCreate: false, canDelete: false, pending: [] });
    expect(others).toMatchObject({ panel: null, rest: [] });
    expect([others.resume, others.skipIntro, others.report]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('keeps everything else in the order it was written, text included', () => {
    const { rest } = sortSlots([
      'loose',
      false,
      <p key="one">one</p>,
      null,
      <Player.Title key="t">title</Player.Title>,
      <div key="wrapped">
        <Player.Title>wrapped</Player.Title>
      </div>,
    ]);

    expect(rest).toHaveLength(3);
    expect(rest.slice(0, 2).map(textOf)).toEqual(['loose', 'one']);
  });

  it('starts from empty slots each time', () => {
    sortSlots(<Player.Resume at={90} />);

    expect(sortSlots(null).resume).toBeUndefined();
  });
});
