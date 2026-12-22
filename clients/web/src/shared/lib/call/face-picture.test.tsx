// @vitest-environment jsdom

import { onScreen } from '@kromatv/ui/testing';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrowserPicture } from '#web/shared/lib/call/browser-camera';
import { FacePicture } from '#web/shared/lib/call/face-picture.component';

class PageStream extends EventTarget {
  readonly id = 'a stream';
}

function drawn({ mirrored }: { mirrored: boolean }) {
  const stream = new PageStream();
  const picture: BrowserPicture = Reflect.construct(BrowserPicture, [stream]);
  const { container } = render(onScreen(<FacePicture picture={picture} mirrored={mirrored} />));
  return { stream, video: container.querySelector('video') };
}

describe('the moving picture of a face', () => {
  it('plays what the connection brings, silent, by itself and in its place', () => {
    const { stream, video } = drawn({ mirrored: false });

    expect(video?.srcObject).toBe(stream);
    expect(video?.muted).toBe(true);
    expect(video?.autoplay).toBe(true);
    expect(video?.hasAttribute('playsinline')).toBe(true);
  });

  it('turns the person around as a mirror does', () => {
    const faces = [false, true].map((mirrored) => drawn({ mirrored }).video?.className);

    expect(faces[0]).not.toBe(faces[1]);
  });

  it('plays nothing it was not made for', () => {
    const { container } = render(
      onScreen(<FacePicture picture={{ id: 'elsewhere' }} mirrored={false} />),
    );

    expect(container.querySelector('video')?.srcObject ?? null).toBeNull();
  });
});
