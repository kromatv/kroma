import type { MediaItem } from '@kromatv/client/media';
import { sizedImageUrl } from '@kromatv/core';
import {
  Box,
  Icon,
  styles,
  Text,
  typeSpec as textRoles,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';
import { FadeImage } from '#mobile/components/fade-image.component';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';

/** What the phone shows in place of the picture while the title plays on an
 *  AirPlay screen: the title's backdrop, dimmed, and where the picture went. */
export function AirPlayStage({ item }: Readonly<{ item: MediaItem }>) {
  const s = useStyles(definition);
  const t = useT();
  const client = useClient();
  const art = sizedImageUrl(client.media.artwork.backdropFor(item), 780);
  return (
    <Box style={s.stage} pointerEvents="none">
      <FadeImage uri={art} seed={item.id} style={s.art} />
      <Box style={s.scrim} />
      <Box style={s.copy}>
        <Icon name="device-tv" size={40} thickness={1.4} color="text" />
        <Text style={s.title}>{t('player.airplayTitle')}</Text>
        <Text style={s.hint}>{t('player.airplayHint')}</Text>
      </Box>
    </Box>
  );
}

const definition = styles({
  stage: { fill: true, center: true, bg: 'bg' },
  art: { fill: true, opacity: 0.35 },
  scrim: { fill: true, bg: 'bg/55' },
  copy: { align: 'center', gap: 6, px: 32 },
  title: {
    mt: 6,
    color: 'text',
    fontSize: textRoles.cardTitle.size,
    fontWeight: '700',
    textAlign: 'center',
  },
  hint: { color: 'text/70', fontSize: textSizes.caption, textAlign: 'center' },
});
