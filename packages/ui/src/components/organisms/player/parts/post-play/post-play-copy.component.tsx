import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusRegion, FocusScope } from '#ui/lib/focus/focus-scope.component';
import { useT } from '#ui/services/i18n';
import type { PostPlayItem, PostPlayProps } from './post-play.component';
import type { PostPlayTier } from './post-play-tiers';

const sDefinition = styles({ actions: { row: true, gap: 14 } });

const copyOf = (tier: PostPlayTier, scope: StyleScope) =>
  sharedStyle(
    `post-play:copy:${tier.copy}`,
    {
      position: 'absolute',
      start: tier.gutter,
      bottom: tier.foot,
      maxWidth: tier.copy,
    },
    scope,
  );

interface PostPlayCopyProps extends Pick<PostPlayProps, 'item' | 'onPlay' | 'onHome'> {
  tier: PostPlayTier;
  /** The entrance it is drawn with. */
  rise: StyleProp<ViewStyle>;
}

/** What to watch next, written on the foot of its art, with the way to it and
 * the way home. */
export function PostPlayCopy(props: Readonly<PostPlayCopyProps>) {
  const { item, tier, rise } = props;
  const scope = useStyleScope();
  const t = useT();
  return (
    <Animated.View style={[copyOf(tier, scope), rise]}>
      <Text variant={tier.eyebrow} color="accentText" mb={12}>
        {t('player.upNextTitle')}
      </Text>
      <Text lines={2} variant={tier.title} mb={12}>
        {item.title}
      </Text>
      <Facts item={item} tier={tier} />
      {item.overview ? (
        <Text lines={3} variant={tier.overview} color="text/64" mb={26}>
          {item.overview}
        </Text>
      ) : null}
      <Actions {...props} />
    </Animated.View>
  );
}

function Facts({ item, tier }: Readonly<{ item: PostPlayItem; tier: PostPlayTier }>) {
  const { rating, subtitle } = item;
  if (!rating && !subtitle) {
    return null;
  }
  return (
    <Box row align="center" gap={10} mb={12}>
      {rating ? (
        <>
          <Text variant={tier.mark} color="accentText">
            {`${rating.toFixed(1)}★`}
          </Text>
          <Text variant={tier.meta} color="textDim">
            ·
          </Text>
        </>
      ) : null}
      {subtitle ? (
        <Text lines={1} variant={tier.meta} color="text/72">
          {subtitle}
        </Text>
      ) : null}
    </Box>
  );
}

function Actions({ item, tier, onPlay, onHome }: Readonly<PostPlayCopyProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <FocusScope bridge={false} entryKey={item.id}>
      <FocusRegion style={s.actions}>
        <Button
          variant="primary"
          size={tier.button}
          icon="player-play-filled"
          autoFocus
          onPress={onPlay}
          label={t('player.play')}
        />
        <Button
          variant="glass"
          size={tier.button}
          icon="home"
          onPress={onHome}
          label={t('nav.home')}
        />
      </FocusRegion>
    </FocusScope>
  );
}
