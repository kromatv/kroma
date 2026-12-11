import { type ImagePickerOptions, launchImageLibraryAsync } from 'expo-image-picker';

/** One image from the photo library, as the bytes an upload sends. Resolves
 *  null when the person closes the library without choosing one. */
export async function pickImage(options: ImagePickerOptions = {}): Promise<Blob | null> {
  const chosen = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    ...options,
  });
  const asset = chosen.assets?.[0];
  if (chosen.canceled || !asset) {
    return null;
  }
  const file = await fetch(asset.uri);
  return file.blob();
}
