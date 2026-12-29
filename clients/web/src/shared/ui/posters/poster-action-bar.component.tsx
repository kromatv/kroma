import type { Reaction } from '@kromatv/client/playback';
import { i18n } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, IconButton, type IconName, Menu, ReactionPicker } from '@kromatv/ui/kit';
import { lazy, Suspense } from 'react';

const RatePicker = lazy(
  i18n.withWords(async () => ({
    default: (await import('#web/shared/ui/posters/rate-picker.component')).RatePicker,
  })),
);

export interface PosterAction {
  key: string;
  icon: IconName;
  label: string;
  onSelect: () => void;
  active?: boolean;
  pressed?: boolean;
  disabled?: boolean;
}

export interface PosterRating {
  reaction?: Reaction | null;
  onReact?: (next: Reaction | null) => void;
}

const INLINE = 2;
const DISC = 32;
const GLYPH = 16;

function ActionDisc({ action }: Readonly<{ action: PosterAction }>) {
  return (
    <IconButton
      variant="scrim"
      active={action.active}
      diameter={DISC}
      glyph={GLYPH}
      icon={action.icon}
      label={action.label}
      pressed={action.pressed ?? action.active}
      disabled={action.disabled}
      onPress={action.onSelect}
    />
  );
}

function RateDisc({ reaction, onReact }: Readonly<PosterRating>) {
  if (!onReact) {
    return null;
  }
  return (
    <Suspense fallback={null}>
      <RatePicker value={reaction ?? null} onChange={onReact}>
        <ReactionPicker.Trigger variant="scrim" icon="thumb-up" diameter={DISC} glyph={GLYPH} />
      </RatePicker>
    </Suspense>
  );
}

function Overflow({ actions }: Readonly<{ actions: readonly PosterAction[] }>) {
  const t = useT();
  if (actions.length === 0) {
    return null;
  }
  return (
    <Menu.Root label={t('content.moreActions')} align="end">
      <Menu.Trigger variant="scrim" diameter={DISC} glyph={GLYPH} />
      {actions.map((action) => (
        <Menu.Item
          key={action.key}
          icon={action.icon}
          label={action.label}
          disabled={action.disabled}
          onSelect={action.onSelect}
        />
      ))}
    </Menu.Root>
  );
}

export interface PosterActionBarProps extends PosterRating {
  actions: readonly PosterAction[];
  shown: boolean;
}

/**
 * Nothing at all when `actions` is empty and no `onReact` is given. With
 * `onReact`, a Rate disc after the actions opens not for me, like and love.
 * Hidden with opacity rather than by unmounting, so the discs stay in the tab
 * order. The opacity steps between 0 and 1 rather than fading: a box under 1
 * is a backdrop root, so a fade would leave the discs' frost blind for its
 * whole duration (@kromatv/ui lib/style/css.web).
 */
export function PosterActionBar({ actions, shown, ...rating }: Readonly<PosterActionBarProps>) {
  const t = useT();
  if (actions.length === 0 && !rating.onReact) {
    return null;
  }
  const overflow = actions.length > INLINE + 1 ? actions.slice(INLINE) : [];
  const discs = overflow.length > 0 ? actions.slice(0, INLINE) : actions;
  return (
    <Box
      absolute
      top={8}
      end={8}
      z={2}
      gap={6}
      opacity={shown ? 1 : 0}
      pointerEvents={shown ? 'auto' : 'none'}
      role="toolbar"
      accessibilityLabel={t('content.quickActions')}
    >
      {discs.map((action) => (
        <ActionDisc key={action.key} action={action} />
      ))}
      <RateDisc {...rating} />
      <Overflow actions={overflow} />
    </Box>
  );
}
