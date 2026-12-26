import { Showcase } from '@kromatv/ui/kit/organisms/showcase';
import type { ListedModule } from '#site/lib/listed-module';
import { shelfOf } from '#site/lib/shelves';

/** The few modules the front of the store shows large, each in the colours of
 *  its icon. */
export function ModuleShowcase({ modules }: Readonly<{ modules: readonly ListedModule[] }>) {
  if (modules.length === 0) {
    return null;
  }
  return (
    <Showcase.Root>
      {modules.map((m) => (
        <Showcase.Item key={m.id} ramp={m.ramp} href={`/module/${m.id}`} role="link">
          <Showcase.Media src={m.icon} />
          <Showcase.GroupLabel>{shelfOf(m).title}</Showcase.GroupLabel>
          <Showcase.Title>{m.tagline ?? m.name}</Showcase.Title>
          <Showcase.Label>{m.name}</Showcase.Label>
          {m.author ? <Showcase.Subtitle>{m.author}</Showcase.Subtitle> : null}
        </Showcase.Item>
      ))}
    </Showcase.Root>
  );
}
