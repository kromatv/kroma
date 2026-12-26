import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Img } from '#ui/components/atoms/img';
import { ScrollArea } from '#ui/components/atoms/scroll-area';
import { Text } from '#ui/components/atoms/text';
import { Veil } from '#ui/components/atoms/veil';
import { styles, useBreakpoint } from '#ui/core';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { childKey, directChildren, sortParts } from '#ui/lib/parts/parts';

type CoverSize = 'md' | 'lg';

const REEL_COVER = 260;
const MEDIA: Readonly<Record<CoverSize, { side: number; radius: 'lg' | 'largeDisc' }>> = {
  md: { side: 44, radius: 'lg' },
  lg: { side: 184, radius: 'largeDisc' },
};

const [ShowcaseContext, useShowcase] = partContext<{ size: CoverSize }>('Showcase.Root');
const LEADS = { size: 'lg' } as const;
const FOLLOWS = { size: 'md' } as const;

interface ShowcaseRootProps {
  /** The `Item`s, the first of which leads. Three fill the layout. */
  children?: ReactNode;
}

function Reel({ covers }: Readonly<{ covers: ReactNode[] }>) {
  return (
    <ScrollArea orientation="horizontal">
      <Box row gap={12} align="stretch">
        {covers.map((cover, at) => (
          <Box key={childKey(cover, at)} w={REEL_COVER} minH={208}>
            {cover}
          </Box>
        ))}
      </Box>
    </ScrollArea>
  );
}

function Followers({ covers }: Readonly<{ covers: ReactNode[] }>) {
  return covers.length > 0 ? (
    <Box style={s.others}>
      {covers.map((cover, at) => (
        <Box key={childKey(cover, at)} style={s.other}>
          {cover}
        </Box>
      ))}
    </Box>
  ) : null;
}

function Root({ children }: Readonly<ShowcaseRootProps>) {
  const phone = useBreakpoint() === 'base';
  const covers = directChildren(children);
  if (phone) {
    return (
      <ShowcaseContext value={FOLLOWS}>
        <Reel covers={covers} />
      </ShowcaseContext>
    );
  }
  const [lead, ...others] = covers;
  return (
    <Box style={s.wide}>
      <ShowcaseContext value={LEADS}>
        <Box style={s.lead}>{lead}</Box>
      </ShowcaseContext>
      <ShowcaseContext value={FOLLOWS}>
        <Followers covers={others} />
      </ShowcaseContext>
    </Box>
  );
}

interface ShowcaseItemProps extends Omit<FocusableProps, 'children' | 'style' | 'label'> {
  /** The gradient the cover is painted with. Its text is white on either ground,
   *  so both ends must be dark enough for it. */
  ramp: string;
  /** The cover's parts. Its `Label` names the control to assistive tech. */
  children?: ReactNode;
}

/** One cover: a single control, painted with its own colours. */
function Item({ ramp, children, ...control }: Readonly<ShowcaseItemProps>) {
  const { size } = useShowcase('Item');
  const [media, group, title, foot] = sortFaces(children);
  const leads = size === 'lg';
  return (
    <Focusable {...control} label={nameOf(foot)} style={s.cover}>
      <Veil ramp={ramp} />
      {leads ? <Box style={s.art}>{media}</Box> : null}
      <Box style={leads ? s.leadText : s.text}>
        <Box gap={6}>
          {group}
          {title}
        </Box>
        <Box row gap={12} align="center">
          {leads ? null : media}
          <Box flex minW={0}>
            {foot}
          </Box>
        </Box>
      </Box>
    </Focusable>
  );
}

function sortFaces(children: ReactNode) {
  const [media, words] = sortParts(children, Media);
  const [group, title, foot] = sortParts(words, GroupLabel, Title);
  return [media, group, title, foot] as const;
}

/** The mark of what the cover shows: large beside the words of the cover that
 *  leads, small beside the name of the others. */
function Media({ src }: Readonly<{ src: string | null | undefined }>) {
  const { side, radius } = MEDIA[useShowcase('Media').size];
  return (
    <Box w={side} h={side} shrink={0} radius={radius} overflow="hidden" bg="white/12">
      {src ? <Img src={src} fit="cover" fill /> : null}
    </Box>
  );
}

/** The family the thing belongs to, over the title. */
function GroupLabel(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="overline" color="white/84" {...props} />;
}

/** What the cover says, in one sentence. */
function Title({ children }: Readonly<{ children: ReactNode }>) {
  const leads = useShowcase('Title').size === 'lg';
  return (
    <Text variant={leads ? 'heading' : 'title'} color="white" lines={leads ? 5 : 3}>
      {children}
    </Text>
  );
}

/** The name of the thing, at the foot of its cover. */
function Label(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="label" color="white" lines={1} {...props} />;
}

/** The line under the name: who made it, or what state it is in. */
function Subtitle(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="meta" color="white/84" lines={1} {...props} />;
}

const s = styles({
  cover: {
    grow: 1,
    radius: 'xl',
    overflow: 'hidden',
    ':hover': { opacity: 0.94 },
    ':press': { opacity: 0.88 },
  },
  text: { grow: 1, justify: 'space-between', gap: 20, p: 20 },
  leadText: { grow: 1, justify: 'space-between', gap: 20, p: 24, pe: 248 },
  art: { absolute: true, end: 32, top: 0, bottom: 0, justify: 'center', pointerEvents: 'none' },
  wide: { gap: 16, '@lg': { row: true, minH: 376 } },
  lead: { minH: 300, '@lg': { minH: 0, flex: 5 } },
  others: { row: true, gap: 16, '@lg': { row: false, flex: 3 } },
  other: { flex: 1, minH: 180, '@lg': { flex: 0, grow: 1 } },
});

/**
 * The few things the front of a store shows large, each on its own colours. The
 * first one leads. On a phone they stand in a row that scrolls sideways.
 *
 * ```tsx
 * <Showcase.Root>
 *   {featured.map((app) => (
 *     <Showcase.Item key={app.id} ramp={app.ramp} onPress={() => open(app.id)}>
 *       <Showcase.Media src={app.icon} />
 *       <Showcase.GroupLabel>{app.category}</Showcase.GroupLabel>
 *       <Showcase.Title>{app.tagline}</Showcase.Title>
 *       <Showcase.Label>{app.name}</Showcase.Label>
 *       <Showcase.Subtitle>{app.author}</Showcase.Subtitle>
 *     </Showcase.Item>
 *   ))}
 * </Showcase.Root>
 * ```
 */
const Showcase = { Root, Item, Media, GroupLabel, Title, Label, Subtitle };

export type { ShowcaseItemProps, ShowcaseRootProps };
export { Showcase };
