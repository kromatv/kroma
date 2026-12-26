import type { StoreModule } from '@kromatv/client/modules';
import { moduleTint, moduleWords, tintRamp } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Showcase } from '@kromatv/ui/kit';
import { SHELF, shelfOf } from '#admin/features/modules/module-shelves';

interface FeaturedProps {
  modules: readonly StoreModule[];
  onOpen: (id: string) => void;
}

/** The few modules the front of the store shows large, each in the colours of
 *  its icon. */
export function Featured({ modules, onOpen }: Readonly<FeaturedProps>) {
  const t = useT();
  const locale = useLocale();
  if (modules.length === 0) {
    return null;
  }
  return (
    <Showcase.Root>
      {modules.map((m) => {
        const { name, tagline } = moduleWords(m, locale);
        const state = m.installedVersion ? t('admin.modulesInstalled') : m.author;
        return (
          <Showcase.Item
            key={m.id}
            ramp={tintRamp(moduleTint(m.icon))}
            onPress={() => onOpen(m.id)}
          >
            <Showcase.Media src={m.icon} />
            <Showcase.GroupLabel>{t(SHELF[shelfOf(m.category)].title)}</Showcase.GroupLabel>
            <Showcase.Title>{tagline ?? name}</Showcase.Title>
            <Showcase.Label>{name}</Showcase.Label>
            {state ? <Showcase.Subtitle>{state}</Showcase.Subtitle> : null}
          </Showcase.Item>
        );
      })}
    </Showcase.Root>
  );
}
