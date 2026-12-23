// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeController } from '#ui/components/organisms/player/player.fixture';
import { onScreen } from '#ui/testing';
import { SettingsPanel } from './settings-panel.component';
import { panelProps } from './settings-panel.fixture';

afterEach(cleanup);

type Panel = Parameters<typeof panelProps>[0];

const open = (over: Panel) =>
  render(onScreen(<SettingsPanel {...panelProps({ controller: fakeController(), ...over })} />));

const inTheMenu = () => screen.queryByText('Settings') !== null;

describe('a pick in the player settings', () => {
  it('changes the quality and returns to the menu', () => {
    const setQuality = vi.fn();
    open({ initialView: 'quality', controller: fakeController({ setQuality }) });

    fireEvent.click(screen.getByLabelText('Auto · 2160p HEVC'));

    expect(setQuality).toHaveBeenCalledWith('auto');
    expect(inTheMenu()).toBe(true);
  });

  it('changes the audio track and returns to the menu', () => {
    const setAudio = vi.fn();
    open({ initialView: 'audio', controller: fakeController({ setAudio }) });

    fireEvent.click(screen.getByLabelText('AC3 5.1'));

    expect(setAudio).toHaveBeenCalledWith(1);
    expect(inTheMenu()).toBe(true);
  });

  it('changes the audio filter and returns to the menu', () => {
    const setAudioFilter = vi.fn();
    open({ initialView: 'audioFilter', controller: fakeController({ setAudioFilter }) });
    expect(screen.getByLabelText('Off').getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByLabelText('Night mode'));

    expect(setAudioFilter).toHaveBeenCalledWith('night');
    expect(inTheMenu()).toBe(true);
  });

  it('changes the subtitle track and returns to the menu', () => {
    const setSubtitle = vi.fn();
    open({ initialView: 'subtitles', controller: fakeController({ setSubtitle }) });

    fireEvent.click(screen.getByLabelText('French'));

    expect(setSubtitle).toHaveBeenCalledWith(1);
    expect(inTheMenu()).toBe(true);
  });

  it('changes the ambient light and returns to the menu', () => {
    const choose = vi.fn();
    open({ initialView: 'ambient', ambient: { mode: 'off', choose } });

    fireEvent.click(screen.getByLabelText('High'));

    expect(choose).toHaveBeenCalledWith('high');
    expect(inTheMenu()).toBe(true);
  });

  it('changes the speed and returns to the menu', () => {
    const setRate = vi.fn();
    open({ initialView: 'speed', controller: fakeController({ setRate }) });
    expect(screen.getByLabelText('Normal').getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByLabelText('0.75×'));

    expect(setRate).toHaveBeenCalledWith(0.75);
    expect(inTheMenu()).toBe(true);
  });

  it('changes how the subtitles look and stays', () => {
    const onAppearanceChange = vi.fn();
    open({ initialView: 'appearance', onAppearanceChange });

    fireEvent.click(screen.getByLabelText('XL'));

    expect(onAppearanceChange).toHaveBeenCalledWith({ size: 'xl' });
    expect(inTheMenu()).toBe(false);
  });
});

describe('a view the player has nothing to show in', () => {
  it.each(['ambient', 'report', 'engine', 'chapters'] as const)(
    'draws no row in %s',
    (initialView) => {
      open({ initialView });

      expect(screen.getAllByRole('button').map((row) => row.getAttribute('aria-label'))).toEqual([
        'Close',
        'Back',
      ]);
    },
  );
});
