import { declared, onScreen } from '@kromatv/ui/testing';
import { render } from '@testing-library/react';
import { Animated } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import type { VoiceSearchBackend } from '#tv/shared/search/voice-search';
import { TvVoiceSearch } from '#tv/features/catalog/tv-voice-search.component';

vi.hoisted(() => {
  vi.stubEnv('NODE_ENV', 'development');
});

const backend: VoiceSearchBackend = { available: () => true, Session: () => null };

const PULSE_MS = 1800;

function listen() {
  return render(onScreen(<TvVoiceSearch backend={backend} onText={() => {}} onDone={() => {}} />));
}

describe('the halo behind the microphone', () => {
  it('never asks a browser for the native driver it does not have', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    listen();

    const said = [...warn.mock.calls, ...error.mock.calls].map((args) => String(args[0]));
    expect(said.filter((line) => line.includes('useNativeDriver'))).toEqual([]);
  });

  it('schedules no JS animation, the pulse running for as long as the microphone is open', () => {
    const timing = vi.spyOn(Animated, 'timing');

    listen();

    expect(timing).not.toHaveBeenCalled();
  });

  it('breathes off a compositor keyframe rule instead', () => {
    listen();

    // The dialog is in a portal, so the halo is not under the container.
    const breathing = [...document.querySelectorAll('div')].find(
      (el) => declared(el, 'animation-duration') === `${PULSE_MS}ms`,
    );
    expect(breathing).toBeTruthy();
  });
});
