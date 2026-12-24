import { CopyCommand } from '#site/components/developers/copy-command.component';
import { Walkthrough } from '#site/components/developers/walkthrough.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { EXAMPLE_SOURCE } from '#site/lib/developers/guides';
import { LESSONS } from '#site/lib/developers/lessons';
import { SMALL_MODULES } from '#site/lib/developers/small-modules';
import { m } from '#site/paraglide/messages';

/** The example module, built one piece at a time. */
export function Build() {
  return (
    <Section
      id="build"
      title={m.dev_build_title()}
      lead={<Rich to={EXAMPLE_SOURCE}>{m.dev_build_lead()}</Rich>}
    >
      <Walkthrough label={m.dev_build_title()} walks={LESSONS} isOrdered />
      <div className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-4">
        <p className="text-lg text-muted">{m.dev_build_copy()}</p>
        <CopyCommand command="bunx @kromatv/sdk create --example tonight" />
      </div>
    </Section>
  );
}

/** Smaller modules to read from the first line to the last. */
export function SmallModules() {
  return (
    <Section id="examples" title={m.dev_small_title()} lead={m.dev_small_lead()}>
      <Walkthrough label={m.dev_small_title()} walks={SMALL_MODULES} />
    </Section>
  );
}
