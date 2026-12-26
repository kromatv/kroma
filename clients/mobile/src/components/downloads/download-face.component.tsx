import { Box, radius as cornerRadius, Icon, mobileType, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { FadeImage } from '#mobile/components/fade-image.component';
import { radius, type } from '#mobile/lib/theme';
import { DOT } from './dot';

const NBSP = '\u00a0';

interface DownloadFaceProps {
  id: string;
  art: string | null;
  title: string;
  facts: readonly (string | null)[];
  /** One more thing, on a line of its own. */
  note?: string | null;
  noteTone?: 'text' | 'textMuted';
  /** What is drawn over the picture. */
  children?: ReactNode;
}

/** What a row of the downloads page shows of its title: its picture, its name,
 *  and below it `facts`. */
export function DownloadFace(props: Readonly<DownloadFaceProps>) {
  const { id, art, title, facts, note, noteTone = 'textMuted', children } = props;
  const about = facts.flatMap((fact) => fact?.replaceAll(' ', NBSP) ?? []).join(DOT);

  return (
    <Box style={s.face}>
      <Box style={s.picture}>
        <FadeImage uri={art} seed={id} radius={radius.md} style={s.thumb} />
        {children}
      </Box>
      <Box style={s.text}>
        <Text lines={2} style={s.title}>
          {title}
        </Text>
        {about ? (
          <Text lines={2} style={s.about}>
            {about}
          </Text>
        ) : null}
        {note ? (
          <Text lines={2} color={noteTone} style={s.note}>
            {note}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

/** Says that a press on the picture plays it. */
export function PlayMark() {
  return (
    <Box style={s.playMark}>
      <Box style={s.playCircle}>
        <Icon name="player-play-filled" size={14} />
      </Box>
    </Box>
  );
}

const s = styles({
  face: { row: true, flex: true, align: 'center', gap: 12 },
  picture: { w: '40%', maxW: 112 },
  thumb: { w: '100%', aspectRatio: 16 / 9 },
  playMark: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
  playCircle: { center: true, w: 30, h: 30, bg: 'bg/55', radius: cornerRadius.pill },
  text: { flex: true, gap: 2 },
  title: { ...type.body, fontWeight: '600' },
  about: { ...type.caption },
  note: { ...mobileType.caption },
});
