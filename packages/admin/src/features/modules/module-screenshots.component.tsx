import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Gallery } from '@kromatv/ui/kit';

/** The pictures of a module's pages, as the server serves them. Nothing for a
 *  module that shows none. */
export function ModuleScreenshots({ paths }: Readonly<{ paths: readonly string[] }>) {
  const t = useT();
  const { client } = useAdminHost();
  if (paths.length === 0) {
    return null;
  }
  return (
    <Gallery.Root label={t('admin.moduleStore.screenshots')}>
      {paths.map((path, index) => (
        <Gallery.Item
          key={path}
          src={client.media.artwork.resolve(path) ?? path}
          alt={t('admin.moduleStore.screenshot', { number: index + 1, count: paths.length })}
        />
      ))}
    </Gallery.Root>
  );
}
