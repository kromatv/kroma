import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';

const COPIED_MS = 1500;

/** What a control that hands a link over draws: its glyph, and its words now. */
export interface HandOverFace {
  icon: IconName;
  label: MessageKey;
}

const SHARE: HandOverFace = { icon: 'share', label: 'common.share' };
const COPY: HandOverFace = { icon: 'copy', label: 'common.copy' };
const COPIED: HandOverFace = { icon: 'copy', label: 'common.copied' };

/** Hands a text over the shell's way, and says so for a beat after a copy: a
 *  share sheet says it itself. `face` is what a button whose only job is that
 *  draws. */
export function useHandOver() {
  const { handOver } = useAdminPlatform();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const timer = copied ? setTimeout(() => setCopied(false), COPIED_MS) : undefined;
    return () => clearTimeout(timer);
  }, [copied]);
  const give = (text: string) => {
    void handOver.run(text).then((went) => setCopied(went && handOver.kind === 'copy'));
  };
  const copyFace = copied ? COPIED : COPY;
  return { copied, give, face: handOver.kind === 'share' ? SHARE : copyFace };
}
