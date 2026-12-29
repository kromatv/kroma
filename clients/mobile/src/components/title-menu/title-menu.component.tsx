import { Menu, type MenuHold } from '@kromatv/ui/kit';
import { type MenuTitle, subjectOf } from './menu-title';
import { type QuickAction, useQuickActions } from './quick-actions.hook';
import type { PhoneTitleMenuProps } from './title-menu-props';

type TileProps = Pick<MenuHold, 'onLongPress' | 'delayLongPress'> & {
  draw: PhoneTitleMenuProps['children'];
};

function Tile({ draw, onLongPress, delayLongPress }: Readonly<TileProps>) {
  return draw(onLongPress && { onLongPress, delayLongPress });
}

const itemOf = ({ id, label, icon, run }: QuickAction) => (
  <Menu.Item key={id} icon={icon} onSelect={run}>
    {label}
  </Menu.Item>
);

const choiceOf = ({ id, label, icon, run }: QuickAction) => (
  <Menu.Item key={id} value={id} icon={icon} onSelect={run}>
    {label}
  </Menu.Item>
);

function TitleActions({ title }: Readonly<{ title: MenuTitle }>) {
  const { lead, rating, reaction, marks, report } = useQuickActions(title);
  return (
    <Menu.List>
      {itemOf(lead)}
      <Menu.Separator />
      {rating.length > 0 ? (
        <>
          <Menu.Group row value={reaction ?? ''}>
            {rating.map(choiceOf)}
          </Menu.Group>
          <Menu.Separator />
        </>
      ) : null}
      {marks.map(itemOf)}
      <Menu.Separator />
      {itemOf(report)}
    </Menu.List>
  );
}

/** A tile whose long press opens its title's quick actions. They are worked out
 *  once it is held, so a tile at rest reads nothing of its title. */
export function TitleMenu({ title, children, lift = 'page' }: Readonly<PhoneTitleMenuProps>) {
  return (
    <Menu.Root label={subjectOf(title).name}>
      <Menu.Region asChild lift={lift}>
        <Tile draw={children} />
      </Menu.Region>
      <Menu.Panel>
        <TitleActions title={title} />
      </Menu.Panel>
    </Menu.Root>
  );
}
