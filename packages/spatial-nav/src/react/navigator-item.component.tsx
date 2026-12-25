import type { ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { NavigatorItemScope } from './navigator-context';
import { type NavigatorItemOptions, useNavigatorItem } from './navigator-item.hook';
import type { ItemState } from './node-registration.hook';

interface NavigatorItemProps extends NavigatorItemOptions {
  children: ReactNode | ((state: ItemState) => ReactNode);
  style?: StyleProp<ViewStyle>;
}

/** The one thing that takes the focus: a node the navigator can land on, and
 *  the view it draws. */
function NavigatorItem({ children, style, ...options }: Readonly<NavigatorItemProps>) {
  const { id, state, view } = useNavigatorItem(options);
  return (
    <NavigatorItemScope value={id}>
      <View style={style} {...view}>
        {typeof children === 'function' ? children(state) : children}
      </View>
    </NavigatorItemScope>
  );
}

export type { NavigatorItemProps };
export { NavigatorItem };
