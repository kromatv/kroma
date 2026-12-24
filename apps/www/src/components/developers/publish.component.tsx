import { Printout } from '#site/components/developers/printout.component';
import { StoreEntry } from '#site/components/developers/store-entry.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { textLink } from '#site/components/text-link';
import { guide } from '#site/lib/developers/guides';
import { OUTPUTS } from '#site/lib/developers/outputs';
import { m } from '#site/paraglide/messages';

const FACTS = [
  { id: 'signed', title: m.dev_publish_signed, body: m.dev_publish_signed_body },
  { id: 'file', title: m.dev_publish_file, body: m.dev_publish_file_body },
  { id: 'list', title: m.dev_publish_list, body: m.dev_publish_list_body },
  { id: 'version', title: m.dev_publish_version, body: m.dev_publish_version_body },
] as const;

function Facts() {
  return (
    <div>
      <dl className="space-y-8">
        {FACTS.map(({ id, title, body }) => (
          <div key={id}>
            <dt className="font-display text-2xl font-bold tracking-[-0.025em]">{title()}</dt>
            <dd className="mt-2 text-pretty leading-relaxed text-muted">
              <Rich>{body()}</Rich>
            </dd>
          </div>
        ))}
      </dl>
      <a
        href={guide('publishing.md')}
        target="_blank"
        rel="noreferrer noopener"
        className={`mt-8 inline-block ${textLink}`}
      >
        {m.dev_guide()}
      </a>
    </div>
  );
}

/** From a repository on GitHub to a catalog any server can add. */
export function Publish() {
  return (
    <Section id="publish" title={m.dev_publish_title()} lead={m.dev_publish_lead()}>
      <div className="grid items-start gap-x-20 gap-y-12 lg:grid-cols-2">
        <div className="min-w-0">
          <Printout
            title={m.dev_start_window()}
            command="bunx kroma publish"
            lines={OUTPUTS.publish}
          />
          <StoreEntry />
        </div>
        <Facts />
      </div>
    </Section>
  );
}
