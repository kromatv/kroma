import { type NativeModule, requireOptionalNativeModule } from 'expo';

declare class VideoDecodersNativeModule extends NativeModule {
  readonly decodesAv1: unknown;
}

const native = requireOptionalNativeModule<VideoDecodersNativeModule>('VideoDecoders');

/** Whether this phone's own chip decodes AV1 at the size of a film (4K, 10
 * bits). `false` on a build without the native half. */
export function decodesAv1(): boolean {
  return native?.decodesAv1 === true;
}
