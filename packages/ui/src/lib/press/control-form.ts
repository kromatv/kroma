import { NATIVE_FOCUS } from '../focus/native-focus';
import { WEB } from '../platform';
import { NAVIGATED } from './control-platform';

/** Picks a control's form: the navigator node inside a focus scope or on a native television unless its focus is controlled, the cloned link where `asChild` can clone the host, the touch form elsewhere, hosted where the platform has to focus a controlled one. */
export function controlForm({
  controlled,
  scoped,
  asChild,
}: Readonly<{ controlled: boolean; scoped: boolean; asChild: boolean }>) {
  if (!controlled && (scoped || NAVIGATED)) {
    return 'navigator';
  }
  if (asChild && WEB) {
    return 'link';
  }
  return NATIVE_FOCUS && controlled ? 'hosted' : 'touch';
}
