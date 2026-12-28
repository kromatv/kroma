import type { PickedFile } from '@kromatv/admin';
import { Directory, File } from 'expo-file-system';
import { type ImagePickerOptions, launchImageLibraryAsync } from 'expo-image-picker';
import { z } from 'zod';

const BINARY = 'application/octet-stream';
const DataUrlBody = z.string().transform((url) => url.replace(/^data:[^,]*,/, ''));

async function bytesOf(uri: string): Promise<Blob> {
  const file = await fetch(uri);
  return file.blob();
}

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
  return bytesOf(asset.uri);
}

/** A photo for the person's own picture, framed square before it is taken.
 *  Resolves null when the person closes the library without choosing one. */
export const pickPortrait = () => pickImage({ allowsEditing: true, aspect: [1, 1] });

/** One file from the system's document picker, offered by the MIME types
 *  among `kinds` (a file input's `accept`: the picker has no extensions).
 *  Resolves null when the person closes it without choosing one. */
export async function pickFile(kinds: readonly string[]): Promise<PickedFile | null> {
  const picked = await File.pickFileAsync({
    mimeTypes: kinds.filter((kind) => kind.includes('/')),
  });
  if (picked.canceled) {
    return null;
  }
  return { name: picked.result.name, data: await bytesOf(picked.result.uri) };
}

function base64Of(data: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(DataUrlBody.parse(reader.result)));
    reader.addEventListener('error', () => reject(reader.error ?? new Error('unreadable')));
    reader.readAsDataURL(data);
  });
}

function fileIn(folder: Directory, name: string, type: string): File {
  try {
    return folder.createFile(name, type);
  } catch {
    return new File(folder, name);
  }
}

/** Keeps `data` as `name` in a folder the person chooses with the system's
 *  folder picker, over a file of that name already there. Resolves false when
 *  they close it without choosing one. */
export async function saveFile(data: Blob, name: string): Promise<boolean> {
  const folder = await Directory.pickDirectoryAsync().catch(() => null);
  if (!folder) {
    return false;
  }
  const file = fileIn(folder, name, data.type || BINARY);
  await file.write(await base64Of(data), { encoding: 'base64' });
  return true;
}
