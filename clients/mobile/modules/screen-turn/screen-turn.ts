import { type NativeModule, requireOptionalNativeModule } from 'expo';
import { z } from 'zod';

declare class ScreenTurnNativeModule extends NativeModule {
  side(): unknown;
}

const Side = z.enum(['portrait', 'landscape', 'any']).nullable().catch(null);

/** The side the system would turn a free screen to: the one the phone is held
 *  on (iOS), or `any` where it follows the phone (Android with auto-rotate on, a
 *  build without the native half). Null when it turns to none: Android with
 *  auto-rotate off, an iPhone lying flat. With the rotation lock on, an iPhone
 *  says `portrait` however it is held. */
export type ScreenSide = z.infer<typeof Side>;

const native = requireOptionalNativeModule<ScreenTurnNativeModule>('ScreenTurn');

export function screenSide(): ScreenSide {
  return native ? Side.parse(native.side()) : 'any';
}
