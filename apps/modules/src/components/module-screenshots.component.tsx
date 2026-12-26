import { Gallery } from '@kromatv/ui/kit/organisms/gallery';

/** The pictures of a module's pages. Nothing for a module that shows none. */
export function ModuleScreenshots({
  addresses,
}: Readonly<{ addresses: readonly string[] | null | undefined }>) {
  if (!addresses?.length) {
    return null;
  }
  return (
    <Gallery.Root label="Screenshots">
      {addresses.map((address, index) => (
        <Gallery.Item
          key={address}
          src={address}
          alt={`Screenshot ${index + 1} of ${addresses.length}`}
        />
      ))}
    </Gallery.Root>
  );
}
