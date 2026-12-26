import { FactStrip } from '@kromatv/ui/kit/molecules/fact-strip';
import { headlinesOf } from '#site/lib/facts';
import type { ListedModule } from '#site/lib/listed-module';

/** The few facts that settle a choice, on one line under a module's name. */
export function ModuleHeadlines({ module }: Readonly<{ module: ListedModule }>) {
  return (
    <FactStrip.Root>
      {headlinesOf(module).map(({ label, value, icon }) => (
        <FactStrip.Item key={label}>
          <FactStrip.Label>{label}</FactStrip.Label>
          <FactStrip.Value icon={icon}>{value}</FactStrip.Value>
        </FactStrip.Item>
      ))}
    </FactStrip.Root>
  );
}
