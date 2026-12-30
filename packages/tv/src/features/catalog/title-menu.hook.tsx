import type { MediaCard, MediaItem, Show } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { Drawer, type FocusNavHandlers } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { TitleActionList } from '#tv/features/catalog/title-action-list.component';
import { TitleMenuHeader } from '#tv/features/catalog/title-menu-header.component';
import { TitlePeek } from '#tv/features/catalog/title-peek.component';
import { useHeldSheet } from '#tv/shared/sheet-back.hook';

/** The title a held OK opened the menu on. `resume` is a Continue watching
 * tile: a film or an episode the viewer is part way through, `progress` of
 * the way (0..1). */
export type HeldTitle =
  | { kind: 'movie'; item: MediaCard }
  | { kind: 'show'; item: Show }
  | { kind: 'episode'; item: MediaCard }
  | { kind: 'resume'; item: MediaItem; progress: number };

interface TitleMenuProps {
  title: HeldTitle;
  open: boolean;
  onClose: () => void;
}

function TitleMenu({ title, open, onClose }: Readonly<TitleMenuProps>) {
  return (
    <Drawer.Root open={open} onClose={onClose} title={title.item.title} width="md" floating>
      <Drawer.Header>
        <TitleMenuHeader title={title} />
      </Drawer.Header>
      <Drawer.Panel>
        <TitleActionList title={title} onClose={onClose} />
      </Drawer.Panel>
    </Drawer.Root>
  );
}

/** The sheet a held OK slides in over a title tile, YouTube's long press on a
 * TV. The screen renders `menu`, hands `open` to each tile's `onLongPress`, and
 * binds the `onBack` it gets back: the screen's own, answering "not handled"
 * while the sheet is up so Back closes the sheet rather than the screen, and
 * none where the screen binds none. */
export function useTitleMenu(onBack: FocusNavHandlers['onBack']): {
  open: (title: HeldTitle) => void;
  onBack: FocusNavHandlers['onBack'];
  menu: ReactNode;
} {
  const { held, opened, close, ...sheet } = useHeldSheet<HeldTitle>(onBack);
  const Menu = useFlag('newTv') ? TitlePeek : TitleMenu;
  const menu = held ? <Menu title={held} open={opened} onClose={close} /> : null;
  return { open: sheet.open, onBack: sheet.onBack, menu };
}
