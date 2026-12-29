import { createContext, type ReactNode, useContext, useMemo } from 'react';
import {
  type ChangeDetails,
  defineControl,
  type ReasonOf,
  typed,
  useControl,
} from '#ui/lib/control';
import { NONE, toggled } from '#ui/lib/parts/one-or-many';

const menuRadioControl = defineControl('menu-radio', {
  state: { value: '' },
  actions: { pick: (_now, value: string) => ({ value }) },
  reasons: [],
});

const menuCheckboxControl = defineControl('menu-checkbox', {
  state: { value: typed<readonly string[]>(NONE) },
  actions: {
    toggle: ({ value: held }, value: string) => ({ value: toggled(held, value) }),
  },
  reasons: [],
});

/** What changed a radio group's pick: `pick` is a row, `set` a setter. */
type MenuRadioDetails = ChangeDetails<ReasonOf<typeof menuRadioControl>>;

/** What changed a checkbox group's set: `toggle` is a row, `set` a setter. */
type MenuCheckboxDetails = ChangeDetails<ReasonOf<typeof menuCheckboxControl>>;

interface MenuGroupLayout {
  /** Lays a few items side by side, each its glyph over its name, where a finger
   *  picks: a phone's sheet and the system's menu. Elsewhere they stay a list. */
  row?: boolean;
}

interface MenuRadioGroupProps extends MenuGroupLayout {
  multiple?: false;
  /** The value of the item that is chosen; '' is none of them. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string, details: MenuRadioDetails) => void;
  children?: ReactNode;
}

interface MenuCheckboxGroupProps extends MenuGroupLayout {
  /** Each item is checked on its own, and picking one leaves the menu open. */
  multiple: true;
  value?: readonly string[];
  defaultValue?: readonly string[];
  onValueChange?: (next: readonly string[], details: MenuCheckboxDetails) => void;
  children?: ReactNode;
}

type MenuGroupProps = MenuRadioGroupProps | MenuCheckboxGroupProps;

interface MenuChoice {
  multiple: boolean;
  chosen: (value: string) => boolean;
  pick: (value: string) => void;
}

type MenuChoices = ReadonlyMap<string, MenuChoice>;

interface ChoiceSpec {
  id: string;
  props: MenuGroupProps;
}

const ChoicesContext = createContext<MenuChoices>(new Map());

interface KeeperProps<P> {
  id: string;
  props: P;
  children: ReactNode;
}

function RadioKeeper({ id, props, children }: Readonly<KeeperProps<MenuRadioGroupProps>>) {
  const parent = useContext(ChoicesContext);
  const [{ value, pick }] = useControl(menuRadioControl, props);
  const choices = useMemo(
    () => new Map(parent).set(id, { multiple: false, chosen: (each) => each === value, pick }),
    [parent, id, value, pick],
  );
  return <ChoicesContext value={choices}>{children}</ChoicesContext>;
}

function CheckboxKeeper({ id, props, children }: Readonly<KeeperProps<MenuCheckboxGroupProps>>) {
  const parent = useContext(ChoicesContext);
  const [{ value, toggle }] = useControl(menuCheckboxControl, props);
  const choices = useMemo(
    () =>
      new Map(parent).set(id, {
        multiple: true,
        chosen: (each) => value.includes(each),
        pick: toggle,
      }),
    [parent, id, value, toggle],
  );
  return <ChoicesContext value={choices}>{children}</ChoicesContext>;
}

/** Runs the control of every group that holds a choice, above the surface, so
 *  what a closed menu holds is still there when it opens again. */
function MenuChoiceKeepers({
  groups,
  children,
}: Readonly<{ groups: readonly ChoiceSpec[]; children: ReactNode }>) {
  const [first, ...rest] = groups;
  if (!first) {
    return children;
  }
  const { id, props } = first;
  const inner = <MenuChoiceKeepers groups={rest}>{children}</MenuChoiceKeepers>;
  if (props.multiple) {
    return (
      <CheckboxKeeper key={id} id={id} props={props}>
        {inner}
      </CheckboxKeeper>
    );
  }
  return (
    <RadioKeeper key={id} id={id} props={props}>
      {inner}
    </RadioKeeper>
  );
}

function useMenuChoices(): MenuChoices {
  return useContext(ChoicesContext);
}

export type {
  ChoiceSpec,
  MenuCheckboxDetails,
  MenuCheckboxGroupProps,
  MenuChoice,
  MenuChoices,
  MenuGroupProps,
  MenuRadioDetails,
  MenuRadioGroupProps,
};
export { MenuChoiceKeepers, menuCheckboxControl, menuRadioControl, useMenuChoices };
