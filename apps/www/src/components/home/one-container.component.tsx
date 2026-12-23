import { Container } from '#site/components/container.component';
import { MergeScene } from '#site/components/merge/merge-scene.component';
import { Rich } from '#site/components/rich.component';
import { TypedCommand } from '#site/components/terminal/typed-command.component';
import { Lead, Title } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

const COMMAND = String.raw`docker run -d --name kroma \
  --restart unless-stopped \
  -p 4040:4040 \
  -v kroma-data:/data \
  -v /srv/media:/media \
  ghcr.io/kromatv/kroma:latest`;

function Command() {
  return (
    <div className="mx-auto max-w-[46rem]">
      <TypedCommand
        title={m.download_docker_terminal()}
        code={COMMAND}
        outcome={<Rich>{m.home_one_container_running({ address: '`localhost:4040`' })}</Rich>}
      />
    </div>
  );
}

/** Seven programs slide together into one, and the one command that starts it. */
export function OneContainer() {
  return (
    <section className="overflow-x-clip py-20 sm:py-28">
      <Container>
        <div className="mx-auto max-w-[48rem] text-center">
          <Title>{m.home_one_container_title()}</Title>
          <Lead className="mt-6 sm:text-balance sm:text-xl">{m.home_one_container_lead()}</Lead>
        </div>
      </Container>
      <MergeScene />
      <Container>
        <Command />
        <p className="relative mt-8 text-center text-muted">{m.home_one_container_note()}</p>
      </Container>
    </section>
  );
}
