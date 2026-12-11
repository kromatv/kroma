import { afterEach, describe, expect, it, vi } from 'vitest';

const library = vi.hoisted(() => ({ launchImageLibraryAsync: vi.fn() }));
vi.mock('expo-image-picker', () => library);

import { pickImage } from '#mobile/lib/pick-image';

const PHOTO = new Blob(['jpeg'], { type: 'image/jpeg' });

afterEach(() => {
  vi.clearAllMocks();
});

describe('an image from the photo library', () => {
  it('is the bytes of the photo chosen', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photos/one.jpg' }],
    });
    const read = vi.fn(() => Promise.resolve(new Response(PHOTO)));
    vi.stubGlobal('fetch', read);

    const picked = await pickImage();

    expect(picked?.size).toBe(PHOTO.size);
    expect(read).toHaveBeenCalledWith('file:///photos/one.jpg');
  });

  it('is nothing when the library is closed', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });

    await expect(pickImage()).resolves.toBeNull();
  });

  it('is nothing when the library gives no photo back', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [] });

    await expect(pickImage()).resolves.toBeNull();
  });

  it('asks for photos only, with the options a caller adds on top', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });

    await pickImage({ allowsEditing: true, aspect: [1, 1] });

    expect(library.launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
    });
  });
});
