import { Button, styles } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';

const s = styles({ main: { w: '100%', '@md': { w: 'auto' } } });

/** The one thing a title's page is for: playing the title or asking for it. A narrow window gives
 * it a line of its own, over the round buttons. */
export function MainAction(
  props: Readonly<Pick<ComponentProps<typeof Button>, 'icon' | 'label' | 'onPress' | 'loading'>>,
) {
  return <Button {...props} style={s.main} />;
}
