import { type NativeModule, requireOptionalNativeModule } from 'expo';

declare class FilmFileNativeModule extends NativeModule {
  video(uri: string): string;
  forget(uri: string): void;
  cut(uri: string, length: number): Promise<void>;
}

const native = requireOptionalNativeModule<FilmFileNativeModule>('FilmFile');

/** Whether this phone keeps its downloads as `.kmov` files. Only an iPhone does. */
export const keepsFilmFiles = native !== null;

/** The address the player opens the video at `uri` by. A `.kmov` gets a second
 *  name that ends in `.mp4`, since iOS tells what a file is by its extension. It
 *  is not copied, and has that name until another film is played. */
export const videoAt = (uri: string): string => (native ? native.video(uri) : uri);

/** Takes back the name `videoAt` gave the video at `uri`: a deleted film would
 *  keep its room under it. */
export const forgetVideo = (uri: string): void => native?.forget(uri);

/** Drops what `uri` holds past its first `length` bytes. */
export async function cutFile(uri: string, length: number): Promise<void> {
  await native?.cut(uri, length);
}
