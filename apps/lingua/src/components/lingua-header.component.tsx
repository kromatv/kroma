import { styles, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Divider } from '@kromatv/ui/kit/atoms/divider';
import { Focusable } from '@kromatv/ui/kit/atoms/focusable';
import { Logo } from '@kromatv/ui/kit/atoms/logo';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { AccountMenu } from '#site/components/account-menu.component';
import { HeaderSections } from '#site/components/header-sections.component';
import { HeaderSignIn } from '#site/components/header-sign-in.component';
import { RouteLink } from '#site/components/route-link.component';
import { SearchButton } from '#site/components/search-button.component';
import { ThemeMenu } from '#site/components/theme-menu.component';
import { useSite } from '#site/lib/use-site.hook';

const sDefinition = styles({
  pinned: { position: 'sticky', top: 0, zIndex: 20 },
});

function Brand() {
  return (
    <Focusable ring asChild label="Lingua home">
      <RouteLink to="/">
        <Row gap={12} align="center">
          <Logo size={24} />
          <Box h={18} shrink={0}>
            <Divider vertical />
          </Box>
          <Text variant="label" color="text">
            Lingua
          </Text>
        </Row>
      </RouteLink>
    </Focusable>
  );
}

function Lines() {
  const viewer = useSite()?.viewer ?? null;
  const wide = useBreakpoint() !== 'base';
  const sections = <HeaderSections viewer={viewer} wide={wide} />;
  return (
    <>
      <Row gap={12} between align="center">
        <Row gap={20} align="center" shrink={1} minW={0}>
          <Brand />
          {wide ? sections : null}
        </Row>
        <Row gap={8} align="center" shrink={0}>
          <SearchButton wide={wide} />
          <ThemeMenu />
          {viewer ? <AccountMenu viewer={viewer} /> : <HeaderSignIn wide={wide} />}
        </Row>
      </Row>
      {wide ? null : sections}
    </>
  );
}

/**
 * Lingua's header, pinned to the top of the window: the mark, the sections
 * with the current one marked, the command menu, the theme, and the account
 * menu or a way to sign in. On a phone the sections take a second line.
 * `onHeight` hears how tall it stands each time that changes.
 */
export function LinguaHeader({ onHeight }: Readonly<{ onHeight: (height: number) => void }>) {
  const s = useStyles(sDefinition);
  return (
    <Box
      style={s.pinned}
      bg="surface1"
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
    >
      <Box px={16} py={10}>
        <Box w="100%" maxW={1080} mx="auto" gap={6}>
          <Lines />
        </Box>
      </Box>
      <Divider />
    </Box>
  );
}
