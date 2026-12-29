import type { MessageKey, Translate } from '@kromatv/i18n';
import type { ReactNode } from 'react';
import {
  MIN_TEXT_OPACITY,
  SUB_COLORS,
  SUB_EDGES,
  SUB_FONTS,
  SUB_SIZES,
  type SubEdge,
  type SubFont,
  type SubtitleAppearance,
} from '#ui/components/organisms/player/lib/subtitle-appearance';
import { Choice, Meter, Sizes, Swatches } from './appearance-controls.component';
import type { Step } from './step-keys';

type Change = Partial<SubtitleAppearance>;

interface Drawn {
  t: Translate;
  at: SubtitleAppearance;
  onChange: (change: Change) => void;
}

export interface AppearanceSetting {
  key: keyof SubtitleAppearance;
  label: MessageKey;
  /** A layer's colour is only worth a row once that layer is visible. */
  shown?: (at: SubtitleAppearance) => boolean;
  stepped: (at: SubtitleAppearance, step: Step) => Change;
  control: (drawn: Drawn) => ReactNode;
}

const EDGE_LABEL: Record<SubEdge, MessageKey> = {
  none: 'subtitle.none',
  raised: 'subtitle.raised',
  depressed: 'subtitle.depressed',
  uniform: 'subtitle.uniform',
  shadow: 'subtitle.shadow',
};

const FONT_LABEL: Record<SubFont, MessageKey> = {
  default: 'player.subFontDefault',
  monoSerif: 'player.subFontMonoSerif',
  propSerif: 'player.subFontPropSerif',
  monoSans: 'player.subFontMonoSans',
  propSans: 'player.subFontPropSans',
  casual: 'player.subFontCasual',
  cursive: 'player.subFontCursive',
  smallCaps: 'player.subFontSmallCaps',
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function next<V>(options: readonly V[], current: V, step: Step): V {
  const from = Math.max(0, options.indexOf(current));
  return options[clamp(from + step, 0, options.length - 1)] ?? current;
}

/** Every row of the panel, in the order the remote walks them: CEA-708's three
 * layers, the text, the box behind it, and the window the block sits in. */
export const APPEARANCE_SETTINGS: readonly AppearanceSetting[] = [
  {
    key: 'size',
    label: 'player.subSize',
    stepped: (at, step) => ({ size: next(SUB_SIZES, at.size, step) }),
    control: ({ at, onChange }) => <Sizes value={at.size} onPick={(size) => onChange({ size })} />,
  },
  {
    key: 'color',
    label: 'player.subColor',
    stepped: (at, step) => ({ color: next<string>(SUB_COLORS, at.color, step) }),
    control: ({ at, onChange }) => (
      <Swatches value={at.color} onPick={(color) => onChange({ color })} />
    ),
  },
  {
    key: 'edge',
    label: 'player.subEdge',
    stepped: (at, step) => ({ edge: next(SUB_EDGES, at.edge, step) }),
    control: ({ t, at }) => <Choice label={t(EDGE_LABEL[at.edge])} />,
  },
  {
    key: 'font',
    label: 'player.subFont',
    stepped: (at, step) => ({ font: next(SUB_FONTS, at.font, step) }),
    control: ({ t, at }) => <Choice label={t(FONT_LABEL[at.font])} />,
  },
  {
    key: 'opacity',
    label: 'player.subOpacity',
    stepped: (at, step) => ({ opacity: clamp(at.opacity + step * 10, MIN_TEXT_OPACITY, 100) }),
    control: ({ t, at }) => <Meter label={t('player.subOpacity')} value={at.opacity} />,
  },
  {
    key: 'bgOpacity',
    label: 'player.subBgOpacity',
    stepped: (at, step) => ({ bgOpacity: clamp(at.bgOpacity + step * 5, 0, 100) }),
    control: ({ t, at }) => <Meter label={t('player.subBgOpacity')} value={at.bgOpacity} />,
  },
  {
    key: 'bgColor',
    label: 'player.subBgColor',
    shown: (at) => at.bgOpacity > 0,
    stepped: (at, step) => ({ bgColor: next<string>(SUB_COLORS, at.bgColor, step) }),
    control: ({ at, onChange }) => (
      <Swatches value={at.bgColor} onPick={(bgColor) => onChange({ bgColor })} />
    ),
  },
  {
    key: 'windowOpacity',
    label: 'player.subWindowOpacity',
    stepped: (at, step) => ({ windowOpacity: clamp(at.windowOpacity + step * 5, 0, 100) }),
    control: ({ t, at }) => <Meter label={t('player.subWindowOpacity')} value={at.windowOpacity} />,
  },
  {
    key: 'windowColor',
    label: 'player.subWindowColor',
    shown: (at) => at.windowOpacity > 0,
    stepped: (at, step) => ({ windowColor: next<string>(SUB_COLORS, at.windowColor, step) }),
    control: ({ at, onChange }) => (
      <Swatches value={at.windowColor} onPick={(windowColor) => onChange({ windowColor })} />
    ),
  },
];
