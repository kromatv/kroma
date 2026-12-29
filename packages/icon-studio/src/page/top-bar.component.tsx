import {
  Box,
  Button,
  IconButton,
  Menu,
  styles,
  Text,
  useCopy,
  useResponsive,
} from '@kromatv/ui/kit';
import { FIRST_DESIGN } from '../design/icon-design';
import { iconSvg } from '../design/icon-svg';
import type { TablerIcons } from '../library/tabler';
import type { Desk } from '../wire';
import { surprise } from './lib/surprise';
import type { SaveState } from './state/autosave.hook';
import { useIcon } from './state/studio-context';

const SAID = {
  untouched: 'Each change is saved to icon.svg',
  saving: 'Saving',
  saved: 'Saved to icon.svg',
};

function saidOf(save: SaveState, { id, server }: Desk): string {
  if (save.kind === 'failed') {
    return `Not saved: ${save.why}`;
  }
  if (id === null) {
    return 'Download it to keep it';
  }
  return save.kind === 'saved' && server
    ? `Saved. kroma dev installs it on ${new URL(server).host}`
    : SAID[save.kind];
}

function Saved() {
  const { desk, save } = useIcon();
  return (
    <Box grow={1} shrink={1} minW={0}>
      <Text variant="label" lines={1} accessibilityRole="header">
        {desk.name}
      </Text>
      <Text
        variant="meta"
        color={save.kind === 'failed' ? 'danger' : 'textDim'}
        accessibilityLiveRegion="polite"
      >
        {saidOf(save, desk)}
      </Text>
    </Box>
  );
}

function BackAndForth() {
  const { undo, redo } = useIcon();
  const ways = [
    { label: 'Undo', icon: 'arrow-back-up', go: undo },
    { label: 'Redo', icon: 'arrow-forward-up', go: redo },
  ] as const;
  return ways.map(({ label, icon, go }) => (
    <IconButton
      key={label}
      icon={icon}
      control="sm"
      label={label}
      disabled={!go}
      onPress={() => go?.()}
    />
  ));
}

function download(svg: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  link.download = 'icon.svg';
  link.click();
  URL.revokeObjectURL(link.href);
}

function More({ onSurprise }: Readonly<{ onSurprise: (() => void) | null }>) {
  const { desk, design, change } = useIcon();
  const { copy } = useCopy();
  const svg = iconSvg(design, desk.name);
  return (
    <Menu.Root label="More">
      <Menu.Trigger />
      <Menu.Item icon="copy" onSelect={() => copy(svg)}>
        Copy the SVG
      </Menu.Item>
      {desk.id === null ? null : (
        <Menu.Item icon="download" onSelect={() => download(svg)}>
          Download the SVG
        </Menu.Item>
      )}
      {onSurprise ? (
        <Menu.Item icon="dice-5" onSelect={onSurprise}>
          Surprise me
        </Menu.Item>
      ) : null}
      <Menu.Separator />
      <Menu.Item icon="restore" onSelect={() => change(FIRST_DESIGN)}>
        Start over
      </Menu.Item>
    </Menu.Root>
  );
}

function Download() {
  const { desk, design } = useIcon();
  return (
    <Button
      size="sm"
      variant="primary"
      icon="download"
      label="Download"
      onPress={() => download(iconSvg(design, desk.name))}
    />
  );
}

/** The module's name, what became of the last change, and what acts on the
 *  whole icon. */
export function TopBar({ icons }: Readonly<{ icons: Promise<TablerIcons> }>) {
  const { desk, change } = useIcon();
  const loose = desk.id === null;
  const tight = useResponsive({ base: true, md: false }) && loose;
  const drawAnew = async () => {
    const tabler = await icons;
    change((now) => surprise(now, tabler, Math.random));
  };
  const shuffle = () => void drawAnew();
  return (
    <Box style={s.bar}>
      <Saved />
      <BackAndForth />
      {tight ? null : (
        <Button size="sm" variant="glass" icon="dice-5" label="Surprise me" onPress={shuffle} />
      )}
      {loose ? <Download /> : null}
      <More onSurprise={tight ? shuffle : null} />
    </Box>
  );
}

const s = styles({
  bar: {
    row: true,
    align: 'center',
    gap: 8,
    px: 20,
    py: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'border',
  },
});
