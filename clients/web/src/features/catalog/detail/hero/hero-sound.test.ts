import { describe, expect, it, vi } from 'vitest';
import { heroSound } from './hero-sound';

const page = ({ song = false, muted = false, clipShown = false, sound = false } = {}) => {
  const toggle = vi.fn();
  const choose = vi.fn();
  const button = heroSound({
    theme: { active: song, muted, toggle },
    clips: { sound, choose },
    clipShown,
  });
  return { button, toggle, choose };
};

describe('heroSound', () => {
  it('has no button on a page with neither a theme nor a clip', () => {
    expect(page().button).toBeNull();
  });

  it('silences the theme, and gives it back', () => {
    const heard = page({ song: true });
    const quiet = page({ song: true, muted: true });

    heard.button?.press();
    quiet.button?.press();

    expect(heard.button).toMatchObject({ heard: true, label: 'content.muteTheme' });
    expect(quiet.button).toMatchObject({ heard: false, label: 'content.unmuteTheme' });
    expect([heard.toggle.mock.calls.length, quiet.toggle.mock.calls.length]).toEqual([1, 1]);
  });

  it('silences the clip and the theme under it in one press', () => {
    const { button, toggle, choose } = page({ song: true, clipShown: true, sound: true });

    button?.press();

    expect(button).toMatchObject({ heard: true, label: 'content.muteClip' });
    expect(choose).toHaveBeenCalledExactlyOnceWith('silent');
    expect(toggle).toHaveBeenCalledOnce();
  });

  it('leaves a theme that is muted already as it is', () => {
    const { button, toggle } = page({ song: true, muted: true, clipShown: true, sound: true });

    button?.press();

    expect(toggle).not.toHaveBeenCalled();
  });

  it('is the button of the theme that plays under a clip without its sound', () => {
    expect(page({ song: true, clipShown: true }).button?.label).toBe('content.muteTheme');
  });

  it('gives the clip its sound where nothing is heard', () => {
    const { button, choose } = page({ song: true, muted: true, clipShown: true });

    button?.press();

    expect(button).toMatchObject({ heard: false, label: 'content.unmuteClip' });
    expect(choose).toHaveBeenCalledExactlyOnceWith('sound');
  });
});
