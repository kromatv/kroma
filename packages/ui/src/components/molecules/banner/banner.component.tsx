import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Ground } from '#ui/components/atoms/ground';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { Veil } from '#ui/components/atoms/veil';
import { styles, useResponsive } from '#ui/core';
import { sortParts } from '#ui/lib/parts/parts';

interface BannerRootProps {
  /** The gradient behind the banner. Its text is white on either ground, so both
   *  ends must be dark enough for it. */
  ramp: string;
  /** The parts. `Media` and `Actions` go to their ends; everything else is the
   *  column of words between them, in the order it is written. */
  children?: ReactNode;
}

function Root({ ramp, children }: Readonly<BannerRootProps>) {
  const [media, actions, words] = sortParts(children, Media, Actions);
  return (
    <Ground tone="dark" style={s.root}>
      <Veil ramp={ramp} />
      <Box style={s.line}>
        {media}
        <Box style={s.words}>{words}</Box>
        {actions}
      </Box>
    </Ground>
  );
}

/** The mark of what the page is about. */
function Media({ src }: Readonly<{ src: string | null | undefined }>) {
  const side = useResponsive(MEDIA);
  return (
    <Box w={side} h={side} shrink={0} radius="row" overflow="hidden" bg="white/12">
      {src ? <Img src={src} fit="cover" fill /> : null}
    </Box>
  );
}

const MEDIA = { base: 84, md: 128 };

/** Names the page, and is its heading to assistive tech. */
function Title({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Text variant={useResponsive(TITLE)} color="white" accessibilityRole="header">
      {children}
    </Text>
  );
}

const TITLE = { base: 'subheading', md: 'h1' } as const;

/** What the thing is for, in a sentence. */
function Subtitle(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="body" color="white/84" {...props} />;
}

/** What can be done with it: at the end of the line, or under it where the line
 *  is too narrow. */
function Actions({ children }: Readonly<{ children: ReactNode }>) {
  return <Box style={s.actions}>{children}</Box>;
}

const s = styles({
  root: { radius: '2xl', overflow: 'hidden' },
  line: { row: true, wrap: true, align: 'center', gap: 16, p: 20, '@md': { gap: 24, p: 28 } },
  words: { grow: 1, shrink: 1, basis: 200, minW: 0, gap: 6 },
  actions: { w: '100%', '@lg': { w: 'auto' } },
});

/**
 * The head of a page about one thing, painted with its own colours: its mark,
 * its name, what it is for and what can be done with it.
 *
 * ```tsx
 * <Banner.Root ramp={app.ramp}>
 *   <Banner.Media src={app.icon} />
 *   <Banner.Title>{app.name}</Banner.Title>
 *   <Banner.Subtitle>{app.tagline}</Banner.Subtitle>
 *   <Banner.Actions>
 *     <Button label="Install" onPress={install} />
 *   </Banner.Actions>
 * </Banner.Root>
 * ```
 */
const Banner = { Root, Media, Title, Subtitle, Actions };

export type { BannerRootProps };
export { Banner };
