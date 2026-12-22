import { useT } from '@kromatv/ui';
import { classes, styles, Text, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import { DirectPlayNotice } from '#web/features/catalog/detail/hero/direct-play-notice.component';
import { DirectorsLine } from '#web/features/catalog/detail/hero/directors-line.component';
import {
  HeroActions,
  type HeroActionsProps,
} from '#web/features/catalog/detail/hero/hero-actions.component';
import { HeroFacts } from '#web/features/catalog/detail/hero/hero-facts.component';
import { overline } from '#web/features/catalog/detail/hero/hero-lines';
import { HeroTitle } from '#web/features/catalog/detail/hero/hero-title.component';
import type { TitleView } from '#web/shared/lib/catalog/title-view';

const PHONE_OVERVIEW_LINES = 4;

// The text column is an element rather than a <Box>, and a flex column at
// that: a plain block leaves react-native-web's <Text> at its own `display:
// inline`, and three of them in a row then run together as one paragraph with
// their margins dropped, which is what put the director, the tagline and the
// overview on the same line.
const sDefinition = styles({
  text: {
    display: 'flex',
    flexDirection: 'column',
    flex: true,
    maxWidth: 600,
  },
  noCaps: { textTransform: 'none' },
  italic: { fontStyle: 'italic' },
});

function Story({ view }: Readonly<{ view: TitleView }>) {
  const s = useStyles(sDefinition);
  const wide = useBreakpoint() !== 'base';
  return (
    <>
      {view.tagline ? (
        <Text variant="meta" color="white/72" mb={12} style={s.italic} onArt>
          {view.tagline}
        </Text>
      ) : null}
      {view.overview ? (
        <Text
          variant="body"
          color="white/86"
          mb={22}
          lines={wide ? undefined : PHONE_OVERVIEW_LINES}
          onArt
        >
          {view.overview}
        </Text>
      ) : null}
    </>
  );
}

/** The hero's text column: what the title is, then what can be done with it. */
export function HeroCopy(props: HeroActionsProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { view } = props;
  const held = heldTitle(view);
  return (
    <div className={classes(s.text)}>
      <Text variant="overline" color="accent" mb={12} style={s.noCaps} onArt>
        {overline(t, view)}
      </Text>
      <HeroTitle title={view.title} originalTitle={view.originalTitle} />
      <HeroFacts view={view} />
      <DirectorsLine directors={view.directors} />
      <Story view={view} />
      <HeroActions {...props} />
      {held ? <DirectPlayNotice item={held.playable} /> : null}
    </div>
  );
}
