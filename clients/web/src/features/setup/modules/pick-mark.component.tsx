import { Box, Icon, Spinner } from '@kromatv/ui/kit';
import type { OfferState } from '#web/features/setup/module-offers';

const MARK = {
  open: { icon: 'plus', bg: 'tint/6', border: 'borderStrong', ink: 'textMuted' },
  picked: { icon: 'check', bg: 'accent', border: 'accent', ink: 'accentInk' },
  installed: { icon: 'check', bg: 'success', border: 'success', ink: 'bg' },
  leaving: { icon: 'x', bg: 'tint/6', border: 'borderStrong', ink: 'textMuted' },
} as const;

/** What the owner chose for an offer, as a mark at the end of its row. */
export function PickMark({ state }: Readonly<{ state: OfferState }>) {
  if (state === 'installing') {
    return <Spinner size={22} />;
  }
  const mark = MARK[state];
  return (
    <Box w={28} h={28} radius="pill" center bg={mark.bg} border={mark.border}>
      <Icon name={mark.icon} size={16} color={mark.ink} />
    </Box>
  );
}
