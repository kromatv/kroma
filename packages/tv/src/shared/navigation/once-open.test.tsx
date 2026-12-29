import { render, screen } from '@testing-library/react';
import { Activity, useEffect } from 'react';
import { expect, it, vi } from 'vitest';
import { OnceOpen } from '#tv/shared/navigation/once-open.component';

const drawn = vi.fn();
const running = vi.fn();

function Cast() {
  drawn();
  useEffect(() => {
    running();
  }, []);
  return <p>the cast</p>;
}

const PAGE = (
  <>
    <h1>Dune</h1>
    <OnceOpen>
      <Cast />
    </OnceOpen>
  </>
);

const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{PAGE}</Activity>;
const isShown = () => screen.getByText('the cast').style.display === '';

it('is drawn unseen with a screen made ahead, and shown once that one opens', () => {
  const { rerender } = render(page('hidden'));

  expect(drawn).toHaveBeenCalledOnce();
  expect(running).not.toHaveBeenCalled();

  rerender(page('visible'));

  expect(drawn).toHaveBeenCalledOnce();
  expect(running).toHaveBeenCalledOnce();
  expect(isShown()).toBe(true);
});

it('leaves the screen it is on to be shown first', () => {
  const opened = vi.fn();
  function Page() {
    useEffect(() => {
      opened();
    }, []);
    return PAGE;
  }

  render(<Page />);

  expect(running).toHaveBeenCalledOnce();
  expect(opened).toHaveBeenCalledBefore(running);
});

it('is still shown when its screen comes back', () => {
  const { rerender } = render(page('visible'));

  rerender(page('hidden'));
  rerender(page('visible'));

  expect(isShown()).toBe(true);
});
