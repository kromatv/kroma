import { type ReactNode, useEffect } from 'react';
import { Animated, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { resolveStyles, type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { radius as cornerRadius } from '#ui/core/tokens';
import { AmbientGlow } from '#ui/lib/ambient-glow/ambient-glow.component';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { StageCornerMask } from '#ui/lib/player/stage-zoom';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import { useT } from '#ui/services/i18n';
import type { AmbientMode } from '../../lib/ambient-light';
import type { StageCard } from '../../lib/stage-card';
import { injectStageStyles } from '../../lib/styles';
import type { SubtitleAppearance } from '../../lib/subtitle-appearance';
import { surfaceShrink } from '../../lib/surface-shrink';
import type { PlayerController } from '../../types';
import { SurfaceRadiusProvider } from '../surface-radius';
import { StageCaptions } from './stage-captions.component';
import { boxAt, type CardHold, cardRect, stageBoxes } from './stage-boxes';
import { useCardCorner, useCardZoom, usePlaneOnCard, useStageCard } from './stage-card.hook';
import { glowWhileHere } from './stage-elsewhere';
import { PICTURE_ID, STAGE_ID } from './stage-ids';

export { PICTURE_ID, STAGE_ID } from './stage-ids';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const sDefinition = styles({
  stage: { fill: true, z: 2, overflow: 'hidden' },
  picture: { fill: true, overflow: 'hidden' },
  maskSurround: { boxShadow: '0 0 0 100vmax #000', pointerEvents: 'none' },
  inert: { pointerEvents: 'none' },
});

const cornerOf = (radius: number, scope: StyleScope) =>
  sharedStyle(`stage:corner:${radius}`, { borderRadius: radius }, scope);

export interface StageProps {
  controller: PlayerController;
  /** The stage's measured size. Only ever read as a ratio, so the unit the
   *  shell reports it in does not matter. */
  stageSize: { width: number; height: number };
  /** The picture is on the settings card. WHICH hold that takes is read off the
   *  surface here (../../lib/surface-shrink), not decided by the caller. */
  settingsShrink: boolean;
  /** The glow cast into the stage the picture leaves empty. Default off; hidden while
   *  the picture is on the settings card. */
  ambient?: AmbientMode;
  appearance: SubtitleAppearance;
  clearance: number;
  locked: boolean;
  elsewhere?: ReactNode;
  onPress: () => void;
  onLongPress: () => void;
  children?: ReactNode;
}

/** The picture and everything drawn on it, full or on the settings card. */
export function Stage(props: Readonly<StageProps>) {
  const { stageSize, settingsShrink, elsewhere } = props;
  const { aspect, surface, setPlaneRect } = props.controller;
  const whole = resolveStyles(sDefinition, useStyleScope()).picture;
  const shrink = surfaceShrink(surface);
  const hold = settingsShrink ? shrink : null;
  const card = useStageCard(stageSize, aspect);
  const { zoom, zoomed } = useCardZoom(shrink, card, props);
  const boxes = stageBoxes(card, hold, whole);
  usePlaneOnCard(hold, card, setPlaneRect);
  useEffect(injectStageStyles, []);

  return (
    <>
      <StagePress {...props} zoomed={zoomed}>
        <StagePicture box={boxes.picture} hold={hold} zoom={zoom}>
          {props.children}
        </StagePicture>
        <AmbientGlow
          stage={stageSize}
          aspect={aspect}
          mode={glowWhileHere(props.ambient, elsewhere)}
          hidden={settingsShrink}
        />
        {elsewhere}
        <StageCaptions {...props} box={boxes.content} />
      </StagePress>
      {shrink === 'plane' && setPlaneRect ? <PlaneMask card={card} shown={hold !== null} /> : null}
    </>
  );
}

type StagePressProps = Readonly<
  Pick<StageProps, 'controller' | 'onPress' | 'onLongPress' | 'children'> & {
    zoomed: StyleProp<ViewStyle>;
  }
>;

function StagePress({ controller, onPress, onLongPress, zoomed, children }: StagePressProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <AnimatedPressable
      {...VIRTUAL_FOCUS}
      accessibilityRole="button"
      accessibilityLabel={controller.playing ? t('player.pause') : t('player.play')}
      onPress={onPress}
      onLongPress={onLongPress}
      nativeID={STAGE_ID}
      style={[s.stage, NO_OUTLINE, zoomed]}
    >
      {children}
    </AnimatedPressable>
  );
}

interface StagePictureProps {
  box: ViewStyle;
  hold: CardHold;
  zoom: Animated.Value;
  children: ReactNode;
}

// The picture's own box, so the card hugs the film's shape instead of the
// window's. Nothing here is added, removed or given a style key it did not
// already have when the card comes out: a video texture's surface does not
// survive its subtree being rebuilt.
function StagePicture({ box, hold, zoom, children }: Readonly<StagePictureProps>) {
  const scope = useStyleScope();
  const corner = useCardCorner(hold);
  return (
    <Animated.View nativeID={PICTURE_ID} style={[box, cornerOf(corner, scope)]}>
      <SurfaceRadiusProvider radius={corner}>{children}</SurfaceRadiusProvider>
      <StageCornerMask zoom={zoom} />
    </Animated.View>
  );
}

// A hardware plane has no corner radius of its own, so this masks the card.
// Static geometry with only the opacity animated, so the surround shadow
// rasterizes once instead of repainting every frame.
function PlaneMask({ card, shown }: Readonly<{ card: StageCard; shown: boolean }>) {
  const s = useStyles(sDefinition);
  const { start, top, width, height } = boxAt(cardRect(card));
  return (
    <Box
      absolute
      start={start}
      top={top}
      w={width}
      h={height}
      z={3}
      radius={cornerRadius.dialog}
      opacity={shown ? 1 : 0}
      style={s.maskSurround}
    />
  );
}
