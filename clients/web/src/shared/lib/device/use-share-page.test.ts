// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSharePage } from './use-share-page.hook';

const page = vi.hoisted(() => ({ copyText: vi.fn(), toast: vi.fn() }));

vi.mock('@kromatv/app', () => ({
  shareableLink: async (_: unknown, { origin, path }: { origin: string; path: string }) =>
    `link to ${path} on ${origin}`,
}));
vi.mock('@kromatv/ui', () => ({ useT: () => (key: string) => key }));
vi.mock('@kromatv/ui/kit', () => ({ toast: page.toast }));
vi.mock('#web/shared/lib/device/copy-text', () => ({ copyText: page.copyText }));
vi.mock('#web/shared/lib/providers/web-runtime', () => ({ useWebRuntime: () => ({ client: {} }) }));

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) Version/26.1 Mobile Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143 Safari/537.36';
const LINK = `link to /movies/m1 on ${window.location.origin}`;

function on(userAgent: string, share = vi.fn(async () => undefined)) {
  vi.stubGlobal('navigator', { userAgent, share });
  return share;
}

const sharePage = () => renderHook(useSharePage).result.current('/movies/m1');

beforeEach(() => {
  page.copyText.mockReset().mockResolvedValue(true);
  page.toast.mockReset();
});

describe('sharing a page', () => {
  it('opens the share sheet of a phone', async () => {
    const share = on(IPHONE);

    await sharePage();

    expect(share).toHaveBeenCalledExactlyOnceWith({ url: LINK });
    expect(page.copyText).not.toHaveBeenCalled();
  });

  it('copies nothing when the person closes the sheet', async () => {
    on(IPHONE, vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError')));

    await sharePage();

    expect(page.copyText).not.toHaveBeenCalled();
    expect(page.toast).not.toHaveBeenCalled();
  });

  it('copies the link when the phone refuses its sheet', async () => {
    on(IPHONE, vi.fn().mockRejectedValue(new DOMException('no press', 'NotAllowedError')));

    await sharePage();

    expect(page.copyText).toHaveBeenCalledExactlyOnceWith(LINK);
  });

  it('copies the link on a computer, and says so', async () => {
    const share = on(MAC);

    await sharePage();

    expect(share).not.toHaveBeenCalled();
    expect(page.toast).toHaveBeenCalledExactlyOnceWith({
      message: 'common.linkCopied',
      icon: 'link',
    });
  });

  it('says so when nothing could be copied', async () => {
    on(MAC);
    page.copyText.mockResolvedValue(false);

    await sharePage();

    expect(page.toast).toHaveBeenCalledExactlyOnceWith({
      message: 'common.copyFailed',
      icon: 'alert-triangle',
    });
  });
});
