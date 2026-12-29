import { type ReactNode, useMemo } from 'react';
import { partContext } from '#ui/lib/parts/part-context';
import { MenuChoiceKeepers } from './menu-choice';
import { useMenu, useMenuTree } from './menu-context';
import { type MenuLevel, menuOf } from './menu-tree';

type DrawLevel = (level: MenuLevel) => ReactNode;

const [MenuListContext, useMenuList] = partContext<DrawLevel>('Menu.Panel');

/** The items a component of your own returns to the <Menu.Panel> it stands in:
 *  all that a Root takes after its trigger, as DIRECT children. */
function List({ children }: Readonly<{ children: ReactNode }>) {
  const draw = useMenuList('List');
  const { label } = useMenu('List');
  const { level, choices } = useMemo(() => menuOf(children, label), [children, label]);
  return <MenuChoiceKeepers groups={choices}>{draw(level)}</MenuChoiceKeepers>;
}

/** Draws a menu's level, the one written in the Root or the one its panel works
 *  out. */
function MenuWritten({ children: draw }: Readonly<{ children: DrawLevel }>) {
  const { panel, level } = useMenuTree('Root');
  return panel ? <MenuListContext value={draw}>{panel}</MenuListContext> : draw(level);
}

export { List, MenuWritten };
