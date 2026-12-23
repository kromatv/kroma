import { site } from '@kromatv/site-meta';
import type { ReactNode } from 'react';
import { CodeBlock } from '#site/components/download/code-block.component';
import { IMAGE, ImageChannels } from '#site/components/download/image-channels.component';
import { StepList } from '#site/components/download/step-list.component';
import { Rich } from '#site/components/rich.component';
import { textLink } from '#site/components/text-link';
import { m } from '#site/paraglide/messages';

const COMPOSE = `services:
  kroma:
    image: ${IMAGE}:latest
    restart: unless-stopped
    ports:
      - "4040:4040"
    environment:
      # Library roots INSIDE the container (must match the bind-mount below).
      KROMA_MEDIA_DIRS: /media
    volumes:
      - kroma-data:/data
      - /volume1/video:/media
volumes:
  kroma-data:`;

const CARGO = `# Rust ≥ 1.100 + ffprobe. From the repo:
cd server
KROMA_MEDIA_DIRS=/mnt/media cargo run --release`;

interface OptionProps {
  title: string;
  body: string;
  more?: ReactNode;
  children: ReactNode;
}

function Option({ title, body, more, children }: Readonly<OptionProps>) {
  return (
    <article className="grid gap-x-20 gap-y-7 border-t border-border py-10 sm:py-14 lg:grid-cols-2">
      <div>
        <h3 className="text-[clamp(1.6rem,2.6vw,2.1rem)] font-extrabold leading-tight tracking-[-0.03em]">
          {title}
        </h3>
        <p className="mt-3 text-pretty leading-relaxed text-muted">
          <Rich>{body}</Rich>
        </p>
        {more}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </article>
  );
}

function Docker() {
  return (
    <Option title="Docker" body={m.download_server_docker_body()} more={<ImageChannels />}>
      <CodeBlock label="docker-compose.yml" code={COMPOSE} language="yaml" />
      <CodeBlock label={m.download_docker_terminal()} code="docker compose up -d" />
      <p className="text-sm leading-relaxed text-muted">
        <Rich>{m.download_server_docker_media_body()}</Rich>
      </p>
    </Option>
  );
}

function Synology() {
  return (
    <Option title={m.download_server_synology_title()} body={m.download_server_synology_body()}>
      <StepList
        steps={[
          m.download_server_synology_step_1(),
          m.download_server_synology_step_2(),
          m.download_server_synology_step_3(),
        ]}
      />
    </Option>
  );
}

function Source() {
  return (
    <Option
      title={m.download_server_cargo_title()}
      body={m.download_server_cargo_body()}
      more={
        <a
          href={`${site.repo}/blob/main/server/README.md`}
          target="_blank"
          rel="noreferrer noopener"
          className={`mt-4 inline-block ${textLink}`}
        >
          {m.download_server_cargo_link()}
        </a>
      }
    >
      <CodeBlock label={m.download_docker_terminal()} code={CARGO} />
    </Option>
  );
}

export function ServerOptions() {
  return (
    <>
      <Docker />
      <Synology />
      <Source />
    </>
  );
}
