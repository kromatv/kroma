// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Reel, type ReelProps } from './reel.component';

function files(props: Omit<ReelProps, 'ref'> = {}) {
  const { container } = render(<Reel ref={createRef()} {...props} />);
  return [...container.querySelectorAll('source')].map((file) => file.getAttribute('src'));
}

afterEach(cleanup);

describe('Reel', () => {
  it('is small unless the scene shows it large', () => {
    expect(files()).toEqual(['/reel/films-960.mp4', '/reel/films-960-av1.mp4']);
    expect(files({ size: 'large' })).toEqual([
      '/reel/films-1440.mp4',
      '/reel/films-960.mp4',
      '/reel/films-960-av1.mp4',
    ]);
  });

  it('starts where it is asked to', () => {
    expect(files({ from: 8 })).toEqual(['/reel/films-960.mp4#t=8', '/reel/films-960-av1.mp4#t=8']);
  });
});
