import { shareableLink } from '@kromatv/app';
import { deviceInfo } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { copyText } from '#web/shared/lib/device/copy-text';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const calledOff = (reason: unknown) =>
  reason instanceof DOMException && reason.name === 'AbortError';

function handed(link: string): Promise<boolean> {
  const sheet = 'share' in navigator && deviceInfo(navigator.userAgent, '').kind === 'mobile';
  return sheet
    ? navigator.share({ url: link }).then(() => true, calledOff)
    : Promise.resolve(false);
}

/** Shares a link to `path` of this server, which opens in the KROMA app
 *  wherever that is installed: through the share sheet of a phone or a tablet,
 *  as a copied link elsewhere. */
export function useSharePage(): (path: string) => Promise<void> {
  const t = useT();
  const { client } = useWebRuntime();
  return async (path) => {
    const link = await shareableLink(client, { origin: window.location.origin, path });
    if (await handed(link)) {
      return;
    }
    toast(
      (await copyText(link))
        ? { message: t('common.linkCopied'), icon: 'link' }
        : { message: t('common.copyFailed'), icon: 'alert-triangle' },
    );
  };
}
