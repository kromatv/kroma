import { expect, it } from 'vitest';
import { quickTime } from '../quick-time.fixture';
import { Remote } from './remote';
import { FakeTelevision } from './television.fixture';

quickTime();

const HOME = [
  ['Home', 'Movies', 'Series'],
  ['Play', 'More info'],
];

it('moves up, down, left and right until the frame is on what is wanted, then presses OK', async () => {
  const tv = new FakeTelevision({ Home: HOME, Play: [['Back']] });
  const remote = new Remote(tv, tv.owner());

  await remote.goTo(/^Series$/);
  await remote.choose(/^Play$/);

  expect(tv.done).toEqual(['Right', 'Right', 'Down', 'Left', 'Enter']);
  await expect(remote.texts()).resolves.toEqual(['Back']);
});

it('wakes a screen without a frame', async () => {
  const tv = new FakeTelevision({ Home: [['Pause']] });
  tv.loseFrame();

  await new Remote(tv, tv.owner()).goTo(/^Pause$/).catch(() => undefined);

  expect(tv.done[0]).toBe('Up');
});

it('says what it never reached, and what was there', async () => {
  const tv = new FakeTelevision({ Home: HOME });

  await expect(new Remote(tv, tv.owner()).goTo(/^About$/)).rejects.toThrow(
    'the remote never reached /^About$/ among [Home] | Movies | Series | Play | More info',
  );
});

it('sees a text or a button', async () => {
  const tv = new FakeTelevision({ Home: HOME });

  await expect(new Remote(tv, tv.owner()).see(/^More/)).resolves.toBe('More info');
});

it('says yes to what the television asks before it reads the screen', async () => {
  const tv = Object.assign(new FakeTelevision({ Home: [['Allow']], Allow: HOME }), {
    agree: async () => tv.press('Enter'),
  });

  await expect(new Remote(tv, tv.owner()).see(/^Series$/)).resolves.toBe('Series');
});

it('gives the screen as it came when it holds no text', async () => {
  const tv = new FakeTelevision({ Home: [] });

  await expect(new Remote(tv, tv.owner()).texts()).resolves.toEqual([
    '{"fibers":1,"truncated":false,"rows":[]}',
  ]);
});
