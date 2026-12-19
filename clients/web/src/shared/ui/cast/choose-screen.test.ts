import { DeviceId } from '@kromatv/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { receiver } from '#web/shared/lib/cast/cast.fixture';
import { chooseScreen } from './choose-screen';

const picker = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock('./cast-picker.component', () => ({ castPicker: picker }));

const googleCast = receiver({
  id: 'googlecast.browser',
  name: 'Google Cast',
  platform: 'googlecast',
});
const salon = receiver();

afterEach(() => {
  picker.mockClear();
});

describe('the screen a cast press plays on', () => {
  it('is Google Cast at once when it is the only choice, so the browser asks', async () => {
    expect(await chooseScreen([googleCast])).toBe(DeviceId.parse('googlecast.browser'));
    expect(picker).not.toHaveBeenCalled();
  });

  it('is the one the person picks beside a KROMA television', async () => {
    picker.mockResolvedValueOnce(undefined);

    expect(await chooseScreen([salon, googleCast])).toBeUndefined();
    expect(picker).toHaveBeenCalledOnce();
  });

  it('is the one the person picks with one KROMA television', async () => {
    await chooseScreen([salon]);

    expect(picker).toHaveBeenCalledOnce();
  });

  it('opens AirPlay at once when it is the only choice, inside the press', async () => {
    const show = vi.fn();

    const picked = chooseScreen([], { active: false, show });

    expect(show).toHaveBeenCalledOnce();
    expect(await picked).toBeUndefined();
    expect(picker).not.toHaveBeenCalled();
  });

  it('lists AirPlay beside a lone Google Cast device rather than picking either', async () => {
    const airPlay = { active: false, show: vi.fn() };

    await chooseScreen([googleCast], airPlay);

    expect(picker).toHaveBeenCalledWith({ airPlay });
    expect(airPlay.show).not.toHaveBeenCalled();
  });
});
