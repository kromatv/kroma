import { useT } from '@kromatv/ui';
import {
  Box,
  Icon,
  Img,
  styles,
  Text,
  typeSpec as textRoles,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';

/** What a player shows in place of the picture while an AirPlay screen has it:
 *  the title's art, dimmed, and where the picture went. */
export function AirPlayStage({ art }: Readonly<{ art: string | null }>) {
  const s = useStyles(definition);
  const t = useT();
  return (
    <Box style={s.stage} pointerEvents="none">
      <Img src={art} fill style={s.art} />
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
  art: { opacity: 0.35 },
  scrim: { fill: true, bg: 'bg/55' },
  copy: { align: 'center', gap: 6, px: 32, maxW: 560 },
  title: {
    mt: 6,
    color: 'text',
    fontSize: textRoles.cardTitle.size,
    fontWeight: '700',
    textAlign: 'center',
  },
  hint: { color: 'text/70', fontSize: textSizes.caption, textAlign: 'center' },
});
