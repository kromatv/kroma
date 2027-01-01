import { expect, it, vi } from 'vitest';
import { fakePictures } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { fakeHouse } from './house.fixture';
import { FakeTelevision } from './television.fixture';
import { signInOnTv } from './tv-sign-in';

quickTime();

const SCREENS = [
  "Who's watching?",
  'Add manually',
  'Enter your KROMA server',
  '4821 Waiting for approval',
];

/** A television with a keyboard, which goes to its next screen at each press but the `lost` first. */
function newTelevision(lost = 0) {
  const typed: string[] = [];
  const type = async (text: string) => void typed.push(text);
  const tv = Object.assign(new FakeTelevision({}), { type });
  const says = () => SCREENS[Math.max(0, tv.done.length - lost)] ?? '';
  return { tv: Object.assign(tv, { picture: fakePictures(says) }), typed };
}

it('gives the address of the house and has its code approved', async () => {
  const { tv, typed } = newTelevision();
  const { house, asked } = fakeHouse();

  await signInOnTv(tv, house);

  expect(typed).toEqual(['localhost:4040']);
  expect(asked).toEqual(['/auth/quickconnect/authorize {"code":"4821"}']);
});

it('presses again when the first screen stays', async () => {
  const { tv } = newTelevision(1);

  await signInOnTv(tv, fakeHouse().house);

  expect(tv.done).toHaveLength(4);
});

it('asks for a code once, and says why it was refused', async () => {
  const { tv } = newTelevision();
  const { house } = fakeHouse();
  const tell = vi.fn(() => Promise.reject(new Error('no such code')));

  const signedIn = signInOnTv(tv, { ...house, owner: { ...house.owner, tell } });

  await expect(signedIn).rejects.toThrow(
    'a code the server knows, after 30 seconds. 4821: Error: no',
  );
  expect(tell).toHaveBeenCalledTimes(1);
});
