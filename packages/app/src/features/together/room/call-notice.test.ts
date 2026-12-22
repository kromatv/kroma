import type { DeviceState } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import {
  cameraNotice,
  micNotice,
  suggestsHeadphones,
} from '#app/features/together/room/call-notice';

const STAYED_OFF: DeviceState[] = ['refused', 'settings', 'missing', 'busy', 'insecure'];
const PLAIN: DeviceState[] = ['off', 'opening', 'on'];

describe('what a player says about the microphone', () => {
  it.each(STAYED_OFF)('says why it stayed off once it is %s', (mic) => {
    expect(micNotice(mic, { suggests: true })?.said).toBe(`together.mic.${mic}`);
  });

  it('suggests headphones once it is on, where they help', () => {
    const notice = micNotice('on', { suggests: true });

    expect(notice?.said).toBe('together.mic.headphones');
    expect(suggestsHeadphones(notice)).toBe(true);
    expect(suggestsHeadphones(micNotice('busy', { suggests: true }))).toBe(false);
    expect(suggestsHeadphones(null)).toBe(false);
  });

  it.each(PLAIN)('says nothing while it is %s and headphones would not help', (mic) => {
    expect(micNotice(mic, { suggests: false })).toBeNull();
  });
});

describe('what a player says about the camera', () => {
  it.each([...STAYED_OFF, 'full' as const])('says why it stayed off once it is %s', (camera) => {
    expect(cameraNotice(camera)?.said).toBe(`together.camera.${camera}`);
  });

  it.each(PLAIN)('says nothing while it is %s', (camera) => {
    expect(cameraNotice(camera)).toBeNull();
  });

  it('counts the same words as said again', () => {
    expect(cameraNotice('full')).not.toBe(cameraNotice('full'));
  });

  it('waits for the person only where the settings hold the answer', () => {
    const waiting = STAYED_OFF.filter((camera) => cameraNotice(camera)?.settings);

    expect(waiting).toEqual(['settings']);
  });
});
