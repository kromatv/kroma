import { CopyCommand } from '#site/components/developers/copy-command.component';
import { type Pick, Picker } from '#site/components/developers/picker.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import type { ExamplePath } from '#site/lib/developers/example-files';
import { EXAMPLE_SOURCE } from '#site/lib/developers/guides';
import { sourceOf } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

const SAYS: readonly (readonly [ExamplePath, () => string])[] = [
  ['module.json', m.dev_file_manifest],
  ['server/src/lib.rs', m.dev_file_lib],
  ['server/src/kept.rs', m.dev_file_kept],
  ['server/src/evening.rs', m.dev_file_evening],
  ['server/src/row.rs', m.dev_file_row],
  ['server/src/webhook.rs', m.dev_file_webhook],
  ['server/src/settings.rs', m.dev_file_settings],
  ['server/src/tests.rs', m.dev_file_tests],
  ['migrations/0001_kept.sql', m.dev_file_migration],
  ['ui/src/module.tsx', m.dev_file_module],
  ['ui/src/TonightPage.tsx', m.dev_file_page],
  ['ui/src/api.gen.ts', m.dev_file_api],
  ['locales/en.json', m.dev_file_words],
];

function pickOf([path, says]: (typeof SAYS)[number]): Pick {
  return { id: path, label: path, body: says(), sources: () => [sourceOf(path)] };
}

/** Every file of the example module, to read. */
export function Files() {
  return (
    <Section
      title={m.dev_files_title()}
      lead={<Rich to={EXAMPLE_SOURCE}>{m.dev_files_lead()}</Rich>}
    >
      <div className="mb-12">
        <CopyCommand command="bunx @kromatv/sdk create --example tonight" />
      </div>
      <Picker label={m.dev_files()} picks={SAYS.map(pickOf)} isFiles />
    </Section>
  );
}
