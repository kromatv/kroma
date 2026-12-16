import type { Delivery } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { CopyableLink } from '#admin/features/users/copyable-link.component';

const LINK_KIND = {
  reset: {
    path: '/reset',
    outcome: {
      manual: 'admin.resetManual',
      smtp: 'admin.resetSent',
      relay: 'admin.resetSent',
      inactive: 'admin.resetInactive',
      refused: 'admin.resetRefused',
    },
  },
  verify: {
    path: '/verify-email',
    outcome: {
      manual: 'admin.verificationManual',
      smtp: 'admin.verificationSent',
      relay: 'admin.verificationSent',
      inactive: 'admin.verificationInactive',
      refused: 'admin.verificationRefused',
    },
  },
} as const satisfies Record<string, { path: string; outcome: Record<Delivery, string> }>;

interface Minted {
  kind: 'reset' | 'verify';
  url: string | null;
  token: string;
  delivered: Delivery;
  code?: string;
}

function handCarried(delivered: Delivery): boolean {
  return delivered !== 'smtp' && delivered !== 'relay';
}

function linkFor({ kind, url, token, delivered, code }: Minted, origin: string): string {
  const base = url ?? `${origin}${LINK_KIND[kind].path}?token=${token}`;
  return kind === 'reset' && code && handCarried(delivered) ? `${base}&code=${code}` : base;
}

/** A minted link (reset or verification) with its copy button and the delivery
 *  outcome: sent by email, or left to the owner. A reset's hand-carried link
 *  embeds the code (the owner holds both halves anyway, and their channel is
 *  the trusted one) so the user only picks a new password; an emailed link
 *  never carries it. When the server knows no public URL, the link starts with
 *  the address the console reaches the server at. */
export function LinkResult({ label, ...minted }: Readonly<Minted & { label: string }>) {
  const t = useT();
  const { origin } = useAdminPlatform();
  return (
    <Box gap={8}>
      <CopyableLink label={label} link={linkFor(minted, origin)} />
      <Text variant="meta" color="textMuted">
        {t(LINK_KIND[minted.kind].outcome[minted.delivered])}
      </Text>
    </Box>
  );
}
