import type { PersonDetail } from '@kromatv/client/media';
import { type PersonFact, personFacts, posterColors, sizedImageUrl } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Avatar, Box, Row, styles, tintGradient, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { Biography, FactList, RoleLine } from './person-about.component';

const COMPACT_PORTRAIT = 92;
const WIDE_PORTRAIT = 104;

const sDefinition = styles({ rule: { borderBottomWidth: 1, borderBottomColor: 'border' } });

/** `heading` names the page where the shell's own chrome does not. */
export interface PersonProfileProps {
  name: string;
  detail: PersonDetail | null;
  portrait: string | null | undefined;
  roles: readonly string[];
  titleCount: number;
  heading?: ReactNode;
}

interface Known {
  facts: readonly PersonFact[];
  biography: string | null;
}

function Portrait({
  name,
  path,
  size,
}: Readonly<{ name: string; path: string | null | undefined; size: number }>) {
  const { imageUrl } = useAppPlatform();
  const src = path ? sizedImageUrl(imageUrl(path), size) : null;

  return (
    <Avatar name={name} src={src} size={size} circle gradient={tintGradient(posterColors(name))} />
  );
}

function CompactProfile({
  name,
  portrait,
  roles,
  titleCount,
  heading,
  facts,
  biography,
}: Readonly<PersonProfileProps & Known>) {
  return (
    <Box gap={16} pb={8}>
      <Row gap={16} align="flex-start">
        <Portrait name={name} path={portrait} size={COMPACT_PORTRAIT} />
        <Box flex={1} minW={0} gap={6}>
          {heading}
          <RoleLine roles={roles} titleCount={titleCount} />
          <FactList facts={facts} size="sm" />
        </Box>
      </Row>
      {biography ? <Biography text={biography} lines={3} /> : null}
    </Box>
  );
}

function WideAbout({ facts, biography }: Readonly<Known>) {
  const s = useStyles(sDefinition);

  if (facts.length === 0 && !biography) {
    return null;
  }
  return (
    <Box gap={20} mb={36} pb={28} style={s.rule}>
      {facts.length > 0 ? (
        <Box row wrap gapX={40} gapY={16}>
          <FactList facts={facts} size="md" />
        </Box>
      ) : null}
      {biography ? (
        <Box maxW={768}>
          <Biography text={biography} lines={4} />
        </Box>
      ) : null}
    </Box>
  );
}

function WideProfile({
  name,
  portrait,
  roles,
  titleCount,
  heading,
  facts,
  biography,
}: Readonly<PersonProfileProps & Known>) {
  return (
    <Box>
      <Row gap={22} mb={36}>
        <Portrait name={name} path={portrait} size={WIDE_PORTRAIT} />
        <Box shrink={1} minW={0} gap={6}>
          {heading}
          <RoleLine roles={roles} titleCount={titleCount} />
        </Box>
      </Row>
      <WideAbout facts={facts} biography={biography} />
    </Box>
  );
}

/** Who a person is, above their filmography: portrait, roles, life facts and biography, stacked beside the portrait when compact. */
export function PersonProfile(props: Readonly<PersonProfileProps>) {
  const t = useT();
  const locale = useLocale();
  const { PageGutters } = useAppPlatform();
  const facts = personFacts(t, props.detail, locale);
  const biography = props.detail?.biography?.trim() || null;
  const Layout = useBreakpoint() === 'base' ? CompactProfile : WideProfile;

  return (
    <PageGutters>
      {(gutters) => (
        <Box style={gutters}>
          <Layout {...props} facts={facts} biography={biography} />
        </Box>
      )}
    </PageGutters>
  );
}
