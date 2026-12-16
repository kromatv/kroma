import type { CastMember, CrewMember } from '@kromatv/client/media';
import { directorsOf, jobLabel, type TitleLength, titleLengthMs } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { endsAtClock, useLocale, useT } from '@kromatv/ui';
import {
  AVATAR_GRADIENTS,
  Box,
  Icon,
  PersonCard,
  Rail,
  styles,
  Text,
  typeSpec as textRoles,
  useStyles,
} from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { useClient, useNav } from '#tv/shared/navigation/router';

/** "Se termine à 21h32 si vous lancez maintenant", only when the title's length is known. */
export function EndsAtHint({ title }: Readonly<{ title?: TitleLength | null }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const locale = useLocale();
  const at = endsAtClock(title ? titleLengthMs(title) : 0, locale);
  if (!at) {
    return null;
  }
  return (
    <Box row align="center" gap={9} mt={12}>
      <Icon name="clock" size={16} thickness={1.8} color="accentText" />
      <Text style={s.sectionLabelSm} color="text/55">
        {t('content.endsAt', { time: at })}
      </Text>
    </Box>
  );
}

interface Face {
  name: string;
  role: string | null | undefined;
  profileUrl: string | null | undefined;
}

function billing(t: Translate, cast?: CastMember[] | null, crew?: CrewMember[] | null): Face[] {
  const authors = directorsOf(crew).map((c) => ({
    name: c.name,
    role: jobLabel(t, c.job),
    profileUrl: c.profileUrl,
  }));
  const named = new Set(authors.map((a) => a.name));
  const acting = (cast ?? [])
    .filter((p) => !named.has(p.name))
    .map((p) => ({ name: p.name, role: p.character, profileUrl: p.profileUrl }));
  return [...authors, ...acting].slice(0, 16);
}

/** Who made the title, then who is in it: the directors (a show's creators)
 * lead the row, ahead of the top-billed cast. Shows the real TMDB headshot when
 * present, else a per-position gradient with initials. Each face opens that
 * person's titles. */
export function CastRow({
  cast,
  crew,
}: Readonly<{ cast?: CastMember[] | null; crew?: CrewMember[] | null }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const nav = useNav();
  const faces = useMemo(() => billing(t, cast, crew), [t, cast, crew]);
  if (faces.length === 0) {
    return null;
  }
  return (
    <Box mt={32} gap={16}>
      <Text style={s.sectionLabel} color="text/55">
        {t('content.cast')}
      </Text>
      <Rail.Root inset={6} grow={false}>
        {faces.map((p, i) => (
          <PersonCard
            key={`${p.name}-${p.role ?? ''}`}
            name={p.name}
            role={p.role}
            photo={client.media.artwork.resolve(p.profileUrl, FACE_W)}
            gradient={AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length] as string}
            label={t('person.viewWorks', { name: p.name })}
            onPress={() => nav.go('person', { name: p.name })}
          />
        ))}
      </Rail.Root>
    </Box>
  );
}

const sDefinition = styles({
  sectionLabelSm: { fontSize: textRoles.label.size, fontWeight: '600' },
  sectionLabel: {
    fontSize: textRoles.label.size,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
});

const FACE_W = 96;
