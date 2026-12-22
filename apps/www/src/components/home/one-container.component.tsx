import compose from '#site/assets/compose.yaml?raw';
import { Container } from '#site/components/container.component';
import { CopyButton } from '#site/components/download/copy-button.component';
import { Lead, Title } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

const COMMAND = String.raw`docker run -d --name kroma \
  --restart unless-stopped \
  -p 4040:4040 \
  -v kroma-data:/data \
  -v /srv/media:/media \
  ghcr.io/kromatv/kroma:latest`;

const SERVICES = compose.trimEnd().split('\n\n');

function Command() {
  return (
    <div className="mt-9 rounded-xl bg-surface-1 p-5">
      <pre className="overflow-x-auto text-[0.9rem] leading-relaxed">
        <code className="font-mono">{COMMAND}</code>
      </pre>
      <div className="mt-4 flex items-center justify-between gap-4 text-sm text-muted">
        <p>{m.home_one_container_note()}</p>
        <CopyButton value={COMMAND} />
      </div>
    </div>
  );
}

/** The whole Compose file KROMA stands in for, each service going dark as the
 *  reader scrolls past it, beside the one command that replaces it. */
export function OneContainer() {
  return (
    <section className="py-24 sm:py-36">
      <Container>
        <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
          <div className="self-start lg:sticky lg:top-28">
            <Title>{m.home_one_container_title()}</Title>
            <Lead className="mt-6">{m.home_one_container_lead()}</Lead>
            <Command />
          </div>
          <div
            role="img"
            aria-label={m.home_one_container_file()}
            className="compose max-lg:h-96 max-lg:overflow-hidden"
          >
            {SERVICES.map((service) => (
              <pre key={service} className="compose-service text-[0.82rem] leading-relaxed">
                <code className="font-mono">{service}</code>
              </pre>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
