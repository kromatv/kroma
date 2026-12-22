// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { DirectPlayNotice } from './direct-play-notice.component';

const notice = (codec: string) => (
  <I18nProvider locale="en">
    <DirectPlayNotice
      item={mediaItem({ video: { codec, width: 1920, height: 1080, hdr: false, bitDepth: 8 } })}
    />
  </I18nProvider>
);

afterEach(cleanup);

it('says why this browser cannot play the file', () => {
  const { container } = render(notice('hevc'));

  expect(container.textContent).toBe("This device can't play H.265");
});

it('says nothing of a file it can try to play', () => {
  const { container } = render(notice('mpeg4'));

  expect(container.textContent).toBe('');
});

it('says nothing from the server, which cannot know the browser', () => {
  expect(renderToString(notice('hevc'))).not.toContain('H.265');
});
