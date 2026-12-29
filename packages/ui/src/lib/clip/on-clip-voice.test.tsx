import { act, render } from '@testing-library/react';
import { Activity, useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { speak } from './clip-voice';
import { useOnClipVoice } from './on-clip-voice.hook';

const Voice = () => {
  useEffect(() => speak(), []);
  return null;
};

const Music = ({ turned }: Readonly<{ turned: () => void }>) => {
  useOnClipVoice(turned);
  return null;
};

interface PageProps {
  mode: 'visible' | 'hidden';
  turned: () => void;
}

const Page = ({ mode, turned }: Readonly<PageProps>) => (
  <Activity mode={mode}>
    <Voice />
    <Music turned={turned} />
  </Activity>
);

describe('useOnClipVoice', () => {
  it('tells when a clip starts to be heard and when the last one no longer is', () => {
    const turned = vi.fn();
    render(<Music turned={turned} />);
    expect(turned).not.toHaveBeenCalled();
    const hush: (() => void)[] = [];

    act(() => {
      hush.push(speak(), speak());
    });
    expect(turned).toHaveBeenCalledTimes(1);
    act(() => hush[0]?.());
    expect(turned).toHaveBeenCalledTimes(1);
    act(() => hush[1]?.());

    expect(turned).toHaveBeenCalledTimes(2);
  });

  it('says nothing as its page is hidden or goes, though the clip there stops', () => {
    const turned = vi.fn();
    const view = render(<Page mode="visible" turned={turned} />);
    turned.mockClear();

    view.rerender(<Page mode="hidden" turned={turned} />);
    expect(turned).not.toHaveBeenCalled();
    view.unmount();

    expect(turned).not.toHaveBeenCalled();
  });
});
