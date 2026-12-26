import { Section } from '@kromatv/ui/kit/molecules/section';
import { ModuleTiles } from '#site/components/module-tiles.component';
import type { ListedModule } from '#site/lib/listed-module';
import { relatedTo } from '#site/lib/related';

interface ShelfProps {
  title: string;
  modules: readonly ListedModule[];
}

function Shelf({ title, modules }: Readonly<ShelfProps>) {
  return modules.length > 0 ? (
    <Section.Root>
      <Section.Header>
        <Section.Title size="shelf">{title}</Section.Title>
      </Section.Header>
      <ModuleTiles modules={modules} />
    </Section.Root>
  ) : null;
}

interface ModuleRelatedProps {
  module: ListedModule;
  modules: readonly ListedModule[];
}

/** The modules of the catalog that one needs, and those it goes with. */
export function ModuleRelated({ module, modules }: Readonly<ModuleRelatedProps>) {
  const { needs, worksWith } = relatedTo(module, modules);
  return (
    <>
      <Shelf title="Needed with it" modules={needs} />
      <Shelf title="Goes well with" modules={worksWith} />
    </>
  );
}
