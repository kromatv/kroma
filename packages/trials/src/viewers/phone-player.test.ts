import { expect, it } from 'vitest';
import { quickTime } from '../quick-time.fixture';
import { FakePhone } from './phone.fixture';
import { PhonePlayer } from './phone-player';
import { PhoneSight } from './phone-sight';

quickTime();

function playerOf(phone: FakePhone): PhonePlayer {
  return new PhonePlayer(new PhoneSight(phone));
}

it('wakes the controls that hid, then presses the one asked for', async () => {
  const phone = new FakePhone(['The film'], { 'The film': ['The film', 'Pause'] });

  await playerOf(phone).press(/^Pause$/);

  expect(phone.done).toEqual(['tap The film', 'tap Pause']);
});

it('wakes the controls again when they hid before the press', async () => {
  const phone = new FakePhone(['The film'], {
    'The film': ['The film', 'Pause', 'Forward 10 s'],
    Pause: ['The film'],
  });
  const player = playerOf(phone);

  await player.press(/^Pause$/);
  await player.press(/^Forward/);

  expect(phone.done).toEqual(['tap The film', 'tap Pause', 'tap The film', 'tap Forward 10 s']);
});

it('presses as often as asked before the controls hide again', async () => {
  const phone = new FakePhone(['The film'], { 'The film': ['The film', 'Pause', 'Back 10 s'] });

  await playerOf(phone).press(/^Back/, 3);

  expect(phone.done).toEqual(['tap The film', ...Array.from({ length: 3 }, () => 'tap Back 10 s')]);
});

it('opens the panel for a control that is not on the picture', async () => {
  const phone = new FakePhone(['Pause', 'Settings'], { Settings: ['Forward 10 s', 'Pause'] });

  await playerOf(phone).press(/^Forward/);

  expect(phone.done).toEqual(['tap Settings', 'tap Forward 10 s']);
});

it('chooses a sound, and closes the panel when it stays', async () => {
  const phone = new FakePhone(['Audio tracks'], { 'Audio tracks': ['French', 'Close'] });

  await playerOf(phone).track('sound', /^French/);

  expect(phone.done).toEqual(['tap Audio tracks', 'tap French', 'tap Close']);
});

it('leaves a panel alone that closed by itself', async () => {
  const phone = new FakePhone(['Subtitles: Off'], { 'Subtitles: Off': ['French'] });

  await playerOf(phone).track('subtitles', /^French/);

  expect(phone.done).toEqual(['tap Subtitles: Off', 'tap French']);
});

it('knows an open player by its controls', async () => {
  await expect(playerOf(new FakePhone(['Back 10 s'])).isOpen()).resolves.toBe(true);
  await expect(playerOf(new FakePhone(['Now playing'])).isOpen()).resolves.toBe(true);
  await expect(playerOf(new FakePhone(['Home'])).isOpen()).resolves.toBe(false);
});
