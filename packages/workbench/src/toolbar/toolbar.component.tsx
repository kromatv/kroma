import {
  ARROW,
  Box,
  type ColorValue,
  Focusable,
  HAND,
  type IconName,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import type { StageView } from '../canvas/stage-view.hook';
import { RULE } from '../chrome';
import type { WorkbenchLayout } from '../layout';
import { canRotate } from '../story/viewport';
import { PREVIEW_THEMES } from '../themes';
import { FRAME_CHOICES, SURFACE_CHOICES } from './choices';
import { StoryHistory } from './history-menu.component';
import { CopyLink, ViewSource } from './toolbar-links.component';
import { type Choice, IconTool, Lens, Sep } from './toolbar-menu.component';

/** A lens the host app adds to the toolbar, drawn after the built-ins and
 * behaving exactly like them. */
interface ToolbarLens {
  id: string;
  name: string;
  glyph?: IconName;
  choices: readonly Choice<string>[];
  value: string;
  onChange: (next: string) => void;
}

interface ToolbarProps {
  stage: StageView;
  lenses?: readonly ToolbarLens[];
  layout: WorkbenchLayout;
  /** Opens the component list; set only while the tree is a drawer. */
  onMenu?: () => void;
}

// The accent is the identity here: the swatch is how a reader tells the themes
// apart before committing to one.
const THEME_CHOICES: readonly Choice<string>[] = PREVIEW_THEMES.map(({ id, label, theme }) => ({
  value: id,
  label,
  swatch: theme.colors.accent as ColorValue,
}));

// One id rather than a flag per menu: opening one closes any other.
function useMenus() {
  const [openId, setOpenId] = useState<string | null>(null);
  const close = () => setOpenId(null);
  const menu = (id: string) => ({
    open: openId === id,
    onOpen: () => setOpenId(openId === id ? null : id),
    onClose: close,
  });
  return { anyOpen: openId !== null, close, menu };
}

type Menus = ReturnType<typeof useMenus>;

/** The bar over the canvas: a menu per lens that applies to whatever story is
 * open, and the buttons that take the story somewhere else. */
function Toolbar({ stage, lenses, layout, onMenu }: Readonly<ToolbarProps>) {
  const { anyOpen, close, menu } = useMenus();
  const lensProps = { stage, menu, terse: layout.mode === 'compact' };
  return (
    <Box z={30} style={RULE}>
      {anyOpen ? <Scrim height={layout.height} onPress={close} /> : null}
      {/* The row wears the hand so the gap between two tools does not flicker
          back to the arrow as the pointer crosses it. */}
      <Box row align="center" gap={4} px={layout.gutter - 8} py={5} bg="bg" z={2} style={HAND}>
        {onMenu ? (
          <>
            <IconTool glyph="list" label="Browse components" onPress={onMenu} />
            <Sep />
          </>
        ) : null}
        <FrameLens {...lensProps} />
        <PaintLenses {...lensProps} />
        {lenses?.map(({ id, ...host }) => (
          <Lens key={id} {...menu(id)} {...host} terse={lensProps.terse} />
        ))}
        <Box flex style={ARROW} />
        <StoryHistory {...menu('history')} />
        <ViewSource />
        <CopyLink />
        <FullTool stage={stage} />
      </Box>
    </Box>
  );
}

// Outside the menu it closes, because it covers the whole canvas. A `Focusable`
// so a remote can close the menu too.
function Scrim({ height, onPress }: Readonly<{ height: number; onPress: () => void }>) {
  const s = useStyles(sDefinition);
  return (
    <Focusable
      label="Close menu"
      ring={false}
      onPress={onPress}
      style={[s.scrim, ARROW, { height }]}
    />
  );
}

interface LensProps {
  stage: StageView;
  menu: Menus['menu'];
  terse: boolean;
}

function FrameLens({ stage, menu, terse }: Readonly<LensProps>) {
  return (
    <>
      <Lens
        {...menu('frame')}
        name="Viewport"
        choices={FRAME_CHOICES}
        value={stage.viewport}
        onChange={stage.pickViewport}
        terse={terse}
      />
      {canRotate(stage.viewport) ? <RotateTool stage={stage} /> : null}
    </>
  );
}

function PaintLenses({ stage, menu, terse }: Readonly<LensProps>) {
  return (
    <>
      <Lens
        {...menu('surface')}
        name="Surface"
        glyph="palette"
        choices={SURFACE_CHOICES}
        value={stage.surface}
        onChange={stage.setSurface}
        terse={terse}
      />
      <Lens
        {...menu('theme')}
        name="Theme"
        glyph="color-swatch"
        choices={THEME_CHOICES}
        value={stage.theme}
        onChange={stage.pickTheme}
        terse={terse}
      />
    </>
  );
}

function RotateTool({ stage }: Readonly<{ stage: StageView }>) {
  const { rotate, setRotate } = stage;
  return (
    <IconTool
      glyph={rotate ? 'device-mobile' : 'device-mobile-rotated'}
      label={rotate ? 'Show the frame upright' : 'Turn the frame on its side'}
      active={rotate}
      onPress={() => setRotate(!rotate)}
    />
  );
}

function FullTool({ stage }: Readonly<{ stage: StageView }>) {
  const { full, setFull } = stage;
  return (
    <IconTool
      glyph={full ? 'arrows-minimize' : 'arrows-maximize'}
      label={full ? 'Show the tree and inspector' : 'Give the canvas the whole window'}
      active={full}
      onPress={() => setFull(!full)}
    />
  );
}

const sDefinition = styles({
  // `end: 0` keeps the scrim inside the canvas column, which must never scroll
  // sideways.
  scrim: { absolute: true, top: 0, end: 0, start: 0, z: 1 },
});

export type { Choice, ToolbarLens, ToolbarProps };
export { Toolbar };
